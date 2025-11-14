import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, Alert, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { collection, query, where, onSnapshot, doc, updateDoc, arrayUnion, deleteDoc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

interface FriendRequest {
  id: string;
  fromUserId: string;
  fromUserEmail: string;
  fromUserName: string;
  toUserId: string;
  status: string;
  timestamp?: any;
}

export function NotificationsScreen() {
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState<string[]>([]);
  const currentUser = auth.currentUser;

  useEffect(() => {
    if (!currentUser) return;

    const q = query(
      collection(db, 'friendRequests'),
      where('toUserId', '==', currentUser.uid),
      where('status', '==', 'pending')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const requestsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      })) as FriendRequest[];
      setRequests(requestsData);
      setLoading(false);
    });

    return unsubscribe;
  }, [currentUser]);

  const acceptRequest = async (request: FriendRequest) => {
    setProcessingIds([...processingIds, request.id]);
    try {
      // Add to current user's friends
      const currentUserRef = doc(db, 'users', currentUser!.uid);
      await updateDoc(currentUserRef, {
        friends: arrayUnion({
          uid: request.fromUserId,
          username: request.fromUserName,
          email: request.fromUserEmail,
        })
      });

      // Add to sender's friends
      const senderUserRef = doc(db, 'users', request.fromUserId);
      const currentUserDoc = await getDoc(doc(db, 'users', currentUser!.uid));
      const currentUserData = currentUserDoc.data();
      
      await updateDoc(senderUserRef, {
        friends: arrayUnion({
          uid: currentUser!.uid,
          username: currentUserData?.username || currentUser!.email,
          email: currentUser!.email,
        })
      });

      // Delete the friend request
      await deleteDoc(doc(db, 'friendRequests', request.id));

      Alert.alert('Thành công', 'Đã chấp nhận lời mời kết bạn!');
    } catch (error: any) {
      console.error('Accept request error:', error);
      Alert.alert('Lỗi', error.message);
    } finally {
      setProcessingIds(processingIds.filter(id => id !== request.id));
    }
  };

  const rejectRequest = async (request: FriendRequest) => {
    setProcessingIds([...processingIds, request.id]);
    try {
      // Delete the friend request
      await deleteDoc(doc(db, 'friendRequests', request.id));
      Alert.alert('Đã từ chối', 'Đã từ chối lời mời kết bạn');
    } catch (error: any) {
      console.error('Reject request error:', error);
      Alert.alert('Lỗi', error.message);
    } finally {
      setProcessingIds(processingIds.filter(id => id !== request.id));
    }
  };

  const renderRequest = ({ item }: { item: FriendRequest }) => {
    const isProcessing = processingIds.includes(item.id);
    
    return (
      <View style={styles.requestCard}>
        <View style={styles.requestHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {item.fromUserName.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.requestInfo}>
            <Text style={styles.requestName}>{item.fromUserName}</Text>
            <Text style={styles.requestEmail}>{item.fromUserEmail}</Text>
            <Text style={styles.requestTime}>
              {item.timestamp?.toDate ? item.timestamp.toDate().toLocaleString('vi-VN') : 'Vừa xong'}
            </Text>
          </View>
        </View>
        
        <View style={styles.requestActions}>
          <TouchableOpacity
            style={[styles.acceptButton, isProcessing && styles.buttonDisabled]}
            onPress={() => acceptRequest(item)}
            disabled={isProcessing}
          >
            {isProcessing ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.acceptText}>Chấp nhận</Text>
            )}
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.rejectButton, isProcessing && styles.buttonDisabled]}
            onPress={() => rejectRequest(item)}
            disabled={isProcessing}
          >
            {isProcessing ? (
              <ActivityIndicator size="small" color="#666" />
            ) : (
              <Text style={styles.rejectText}>Từ chối</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4A90E2" />
          <Text style={styles.loadingText}>Đang tải...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>🔔 Thông Báo</Text>
      </View>
      
      {requests.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>📭</Text>
          <Text style={styles.emptyText}>Không có thông báo mới</Text>
          <Text style={styles.emptySubtext}>
            Lời mời kết bạn sẽ hiển thị ở đây
          </Text>
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={item => item.id}
          renderItem={renderRequest}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#4A90E2',
    padding: 20,
    paddingTop: 50,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#999',
  },
  list: {
    padding: 15,
  },
  requestCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 15,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  requestHeader: {
    flexDirection: 'row',
    marginBottom: 15,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#E8F4FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#4A90E2',
  },
  requestInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  requestName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  requestEmail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  requestTime: {
    fontSize: 12,
    color: '#999',
  },
  requestActions: {
    flexDirection: 'row',
    gap: 10,
  },
  acceptButton: {
    flex: 1,
    backgroundColor: '#4A90E2',
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  acceptText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  rejectButton: {
    flex: 1,
    backgroundColor: '#f0f0f0',
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  rejectText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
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
});
