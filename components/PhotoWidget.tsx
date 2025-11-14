import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, Image, StyleSheet, Dimensions, TouchableOpacity, TextInput, Alert } from 'react-native';
import { collection, query, where, limit, onSnapshot, doc, getDoc, addDoc, deleteDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import { db, auth } from '../firebase';

interface Photo {
  id: string;
  imageUrl: string;
  timestamp?: any;
  senderId: string;
  senderName?: string;
  likesCount?: number;
  commentsCount?: number;
}

interface Like {
  id: string;
  photoId: string;
  userId: string;
  timestamp: any;
}

interface Comment {
  id: string;
  photoId: string;
  userId: string;
  username: string;
  text: string;
  timestamp: any;
}

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.65;

export function PhotoWidget({ userId }: { userId: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [friendUids, setFriendUids] = useState<string[]>([]);
  const [likes, setLikes] = useState<{ [photoId: string]: Like[] }>({});
  const [comments, setComments] = useState<{ [photoId: string]: Comment[] }>({});
  const [commentText, setCommentText] = useState<{ [key: string]: string }>({});
  const [showAllComments, setShowAllComments] = useState<{ [key: string]: boolean }>({});
  const currentUser = auth.currentUser;

  useEffect(() => {
    // Fetch friends list first
    const fetchFriends = async () => {
      try {
        const userDoc = await getDoc(doc(db, 'users', userId));
        const userData = userDoc.data();
        const friends = userData?.friends || [];
        const uids = friends.map((f: any) => f.uid);
        // Include current user to see own photos in feed
        setFriendUids([userId, ...uids]);
      } catch (error) {
        console.error('Error fetching friends:', error);
        setFriendUids([userId]); // At least show own photos
      }
    };
    fetchFriends();
  }, [userId]);

  useEffect(() => {
    if (friendUids.length === 0) {
      setPhotos([]);
      setLoading(false);
      return;
    }

    console.log('PhotoWidget: Setting up listener for friendUids:', friendUids);

    // Query photos from self and all friends
    const q = query(
      collection(db, 'photos'),
      where('senderId', 'in', friendUids),
      limit(20)
    );

    const unsubscribe = onSnapshot(
      q, 
      async (snapshot) => {
        console.log('PhotoWidget: Snapshot received, docs count:', snapshot.docs.length);
        const photosData = await Promise.all(
          snapshot.docs.map(async (photoDoc) => {
            const photoData = photoDoc.data();
            console.log('PhotoWidget: Photo data:', photoDoc.id, photoData);
            // Fetch sender info
            try {
              const senderDoc = await getDoc(doc(db, 'users', photoData.senderId));
              const senderData = senderDoc.data();
              return {
                id: photoDoc.id,
                ...photoData,
                senderName: senderData?.username || senderData?.email || 'Unknown',
              } as Photo;
            } catch (error) {
              console.error('PhotoWidget: Error fetching sender:', error);
              return {
                id: photoDoc.id,
                ...photoData,
                senderName: 'Unknown',
              } as Photo;
            }
          })
        );
        // Sort manually by timestamp descending
        photosData.sort((a, b) => {
          if (!a.timestamp || !b.timestamp) return 0;
          return b.timestamp.toMillis() - a.timestamp.toMillis();
        });
        console.log('PhotoWidget: Setting photos:', photosData.length);
        setPhotos(photosData);
        setLoading(false);
      },
      (error) => {
        console.error('PhotoWidget: Snapshot error:', error);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [friendUids]);

  useEffect(() => {
    if (photos.length === 0) return;

    // Listen to likes for all photos
    const photoIds = photos.map(p => p.id);
    const likesQueries = photoIds.map(photoId => {
      const q = query(collection(db, 'likes'), where('photoId', '==', photoId));
      return onSnapshot(q, (snapshot) => {
        const likesData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Like[];
        setLikes(prev => ({ ...prev, [photoId]: likesData }));
      });
    });

    // Listen to comments for all photos
    const commentsQueries = photoIds.map(photoId => {
      const q = query(collection(db, 'comments'), where('photoId', '==', photoId));
      return onSnapshot(q, (snapshot) => {
        const commentsData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Comment[];
        // Sort by timestamp
        commentsData.sort((a, b) => {
          if (!a.timestamp || !b.timestamp) return 0;
          return a.timestamp.toMillis() - b.timestamp.toMillis();
        });
        setComments(prev => ({ ...prev, [photoId]: commentsData }));
      });
    });

    return () => {
      likesQueries.forEach(unsubscribe => unsubscribe());
      commentsQueries.forEach(unsubscribe => unsubscribe());
    };
  }, [photos]);

  const handleLike = async (photoId: string) => {
    if (!currentUser) return;
    try {
      const photoLikes = likes[photoId] || [];
      const existingLike = photoLikes.find(like => like.userId === currentUser.uid);

      if (existingLike) {
        // Unlike: delete the like document
        await deleteDoc(doc(db, 'likes', existingLike.id));
      } else {
        // Like: create new like document
        await addDoc(collection(db, 'likes'), {
          photoId,
          userId: currentUser.uid,
          timestamp: serverTimestamp()
        });
      }
    } catch (error: any) {
      console.error('PhotoWidget: Like error:', error);
      Alert.alert('Lỗi', error.message);
    }
  };

  const handleComment = async (photoId: string) => {
    if (!currentUser || !commentText[photoId]?.trim()) return;
    try {
      const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
      const username = userDoc.data()?.username || currentUser.email || 'User';
      
      await addDoc(collection(db, 'comments'), {
        photoId,
        userId: currentUser.uid,
        username,
        text: commentText[photoId].trim(),
        timestamp: serverTimestamp()
      });
      
      setCommentText({ ...commentText, [photoId]: '' });
    } catch (error: any) {
      console.error('PhotoWidget: Comment error:', error);
      Alert.alert('Lỗi', error.message);
    }
  };

  const renderPhoto = ({ item }: { item: Photo }) => {
    const photoLikes = likes[item.id] || [];
    const photoComments = comments[item.id] || [];
    const isLiked = photoLikes.some(like => like.userId === currentUser?.uid);
    const likesCount = photoLikes.length;
    const commentsCount = photoComments.length;
    const showAll = showAllComments[item.id] || false;
    const displayedComments = showAll ? photoComments.slice(-4) : photoComments.slice(-2);
    const hasMoreComments = photoComments.length > 2;

    const formatCommentTime = (timestamp: any) => {
      if (!timestamp?.toDate) return '';
      const date = timestamp.toDate();
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);

      if (diffMins < 1) return 'vừa xong';
      if (diffMins < 60) return `${diffMins} phút trước`;
      if (diffHours < 24) return `${diffHours} giờ trước`;
      if (diffDays < 7) return `${diffDays} ngày trước`;
      return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    };

    return (
      <View style={styles.photoCard}>
        <Image source={{ uri: item.imageUrl }} style={styles.image} />
        <View style={styles.photoInfo}>
          <Text style={styles.senderName}>📷 {item.senderName}</Text>
          <Text style={styles.timestamp}>
            {item.timestamp?.toDate ? item.timestamp.toDate().toLocaleString('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit'
            }) : 'Vừa xong'}
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => handleLike(item.id)}
            >
              <Text style={styles.actionIcon}>{isLiked ? '❤️' : '🤍'}</Text>
              <Text style={styles.actionText}>{likesCount}</Text>
            </TouchableOpacity>
            <View style={styles.actionButton}>
              <Text style={styles.actionIcon}>💬</Text>
              <Text style={styles.actionText}>{commentsCount}</Text>
            </View>
          </View>

          {displayedComments.length > 0 && (
            <View style={styles.commentsSection}>
              {displayedComments.map((comment) => (
                <View key={comment.id} style={styles.commentItem}>
                  <Text style={styles.comment}>
                    <Text style={styles.commentUsername}>{comment.username}</Text>: {comment.text}
                  </Text>
                  <Text style={styles.commentTime}>{formatCommentTime(comment.timestamp)}</Text>
                </View>
              ))}
              {hasMoreComments && !showAll && photoComments.length > 2 && (
                <TouchableOpacity onPress={() => setShowAllComments({ ...showAllComments, [item.id]: true })}>
                  <Text style={styles.viewMoreText}>
                    Xem thêm {Math.min(photoComments.length - 2, 2)} bình luận...
                  </Text>
                </TouchableOpacity>
              )}
              {showAll && (
                <TouchableOpacity onPress={() => setShowAllComments({ ...showAllComments, [item.id]: false })}>
                  <Text style={styles.viewMoreText}>Thu gọn</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          <View style={styles.commentInput}>
            <TextInput
              style={styles.input}
              placeholder="Viết bình luận..."
              value={commentText[item.id] || ''}
              onChangeText={(text) => setCommentText({ ...commentText, [item.id]: text })}
              onSubmitEditing={() => handleComment(item.id)}
            />
            <TouchableOpacity onPress={() => handleComment(item.id)}>
              <Text style={styles.sendButton}>Gửi</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.loadingText}>Đang tải...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {photos.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>📭</Text>
          <Text style={styles.emptyText}>Chưa có ảnh nào</Text>
          <Text style={styles.emptySubtext}>
            Đăng ảnh hoặc kết bạn để xem ảnh ở đây
          </Text>
        </View>
      ) : (
        <FlatList
          data={photos}
          keyExtractor={item => item.id}
          renderItem={renderPhoto}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.photosList}
          snapToInterval={CARD_WIDTH + 15}
          decelerationRate="fast"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    marginTop: 10,
  },
  photosList: {
    paddingRight: 20,
  },
  photoCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    overflow: 'hidden',
    marginRight: 15,
    width: CARD_WIDTH,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  image: { 
    width: CARD_WIDTH,
    height: CARD_WIDTH * 0.8,
    backgroundColor: '#f0f0f0',
  },
  photoInfo: {
    padding: 12,
  },
  senderName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  timestamp: { 
    fontSize: 11,
    color: '#999',
    marginBottom: 8,
  },
  actions: {
    flexDirection: 'row',
    gap: 15,
    marginBottom: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  actionIcon: {
    fontSize: 20,
  },
  actionText: {
    fontSize: 13,
    color: '#333',
    fontWeight: '600',
  },
  commentsSection: {
    marginBottom: 8,
  },
  commentItem: {
    marginBottom: 6,
  },
  comment: {
    fontSize: 12,
    color: '#333',
    marginBottom: 2,
  },
  commentUsername: {
    fontWeight: '600',
  },
  commentTime: {
    fontSize: 10,
    color: '#999',
    marginLeft: 2,
  },
  viewMoreText: {
    fontSize: 12,
    color: '#4A90E2',
    fontWeight: '600',
    marginTop: 4,
  },
  commentInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingTop: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 13,
  },
  sendButton: {
    color: '#4A90E2',
    fontWeight: '600',
    fontSize: 13,
  },
  emptyState: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 40,
    alignItems: 'center',
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 15,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: '#999',
  },
});