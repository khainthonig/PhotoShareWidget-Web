import React, { useState, useEffect } from 'react';
import { View, Text, Alert, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, Image } from 'react-native';
import { signOut } from 'firebase/auth';
import { doc, getDoc, collection, addDoc, serverTimestamp, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import Constants from 'expo-constants';
import { auth, db } from '../firebase';
import { PhotoWidget } from '../components/PhotoWidget';
import { useNavigation } from '@react-navigation/native';

export function HomeScreen() {
  const [uploading, setUploading] = useState(false);
  const [myPhotos, setMyPhotos] = useState<any[]>([]);
  const [friendsCount, setFriendsCount] = useState(0);
  const user = auth.currentUser;
  const navigation = useNavigation<any>();

  useEffect(() => {
    if (user) {
      console.log('HomeScreen: Setting up listener for user:', user.uid);
      
      // Listen to my photos in realtime
      const q = query(
        collection(db, 'photos'),
        where('senderId', '==', user.uid)
      );
      const unsubscribe = onSnapshot(
        q, 
        (snapshot) => {
          console.log('HomeScreen: Snapshot received, docs count:', snapshot.docs.length);
          const photos = snapshot.docs.map(doc => {
            const data = doc.data();
            console.log('HomeScreen: Photo:', doc.id, data);
            return { id: doc.id, ...data };
          });
          // Sort manually by timestamp descending
          photos.sort((a: any, b: any) => {
            if (!a.timestamp || !b.timestamp) return 0;
            return b.timestamp.toMillis() - a.timestamp.toMillis();
          });
          setMyPhotos(photos);
        },
        (error) => {
          console.error('HomeScreen: Snapshot error:', error);
        }
      );

      // Get friends count
      const fetchFriends = async () => {
        try {
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          const userData = userDoc.data();
          setFriendsCount(userData?.friends?.length || 0);
        } catch (error) {
          console.error('HomeScreen: Error fetching friends:', error);
        }
      };
      fetchFriends();

      return unsubscribe;
    }
  }, [user]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error: any) {
      Alert.alert('Lỗi', error.message);
    }
  };

  const pickAndUploadImage = async () => {
    try {
      // Request permissions
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Cần quyền truy cập', 'Vui lòng cấp quyền truy cập thư viện ảnh');
        return;
      }

      // Pick image
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      setUploading(true);
      let imageUri = result.assets[0].uri;

      // Compress image
      const manipResult = await ImageManipulator.manipulateAsync(
        imageUri,
        [{ resize: { width: 1200 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
      );
      imageUri = manipResult.uri;

      // Convert to base64
      const response = await fetch(imageUri);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1]);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      // Upload to Cloudinary
      const cloudName = Constants.expoConfig?.extra?.CLOUDINARY_CLOUD_NAME;
      const uploadPreset = Constants.expoConfig?.extra?.CLOUDINARY_UPLOAD_PRESET;
      
      if (!cloudName || !uploadPreset) {
        Alert.alert('Lỗi cấu hình', 'Cloudinary chưa được cấu hình đúng');
        setUploading(false);
        return;
      }

      const formData = new FormData();
      formData.append('file', `data:image/jpeg;base64,${base64}`);
      formData.append('upload_preset', uploadPreset);
      formData.append('folder', 'photoshare');

      const uploadResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        { method: 'POST', body: formData }
      );

      const uploadData = await uploadResponse.json();

      if (!uploadResponse.ok) {
        throw new Error(uploadData.error?.message || 'Upload thất bại');
      }

      // Save to Firestore with senderId
      const photoData = {
        senderId: user!.uid,
        imageUrl: uploadData.secure_url,
        timestamp: serverTimestamp(),
      };
      
      console.log('Saving photo to Firestore:', photoData);
      await addDoc(collection(db, 'photos'), photoData);
      console.log('Photo saved successfully');

      Alert.alert('Thành công', 'Đã đăng ảnh! Bạn bè của bạn sẽ thấy ảnh này.');
    } catch (error: any) {
      console.error('Upload error:', error);
      Alert.alert('Lỗi upload', error.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Xin chào! 👋</Text>
          <Text style={styles.email}>{user?.email}</Text>
        </View>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{myPhotos.length}</Text>
          <Text style={styles.statLabel}>Ảnh đã đăng</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{friendsCount}</Text>
          <Text style={styles.statLabel}>Bạn bè</Text>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Đăng ảnh mới</Text>
          <TouchableOpacity 
            style={styles.addFriendButton}
            onPress={() => navigation.navigate('AddFriend')}
          >
            <Text style={styles.addFriendIcon}>👥+</Text>
          </TouchableOpacity>
        </View>
        
        <TouchableOpacity
          style={[styles.uploadButton, uploading && styles.uploadButtonDisabled]}
          onPress={pickAndUploadImage}
          disabled={uploading}
        >
          {uploading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={styles.uploadButtonIcon}>📸</Text>
              <Text style={styles.uploadButtonText}>Chọn & Đăng Ảnh</Text>
            </>
          )}
        </TouchableOpacity>
        <Text style={styles.helperText}>
          Ảnh bạn đăng sẽ hiển thị cho tất cả bạn bè
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Feed 📸</Text>
        <PhotoWidget userId={user!.uid} />
      </View>

      {myPhotos.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ảnh của bạn ({myPhotos.length})</Text>
          <View style={styles.myPhotosGrid}>
            {myPhotos.slice(0, 6).map((photo) => (
              <View key={photo.id} style={styles.myPhotoThumb}>
                <Image 
                  source={{ uri: photo.imageUrl }}
                  style={styles.myPhotoImage}
                  resizeMode="cover"
                />
              </View>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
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
    paddingTop: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  email: {
    fontSize: 14,
    color: '#E0F0FF',
    marginTop: 4,
  },
  logoutButton: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  logoutText: {
    color: '#fff',
    fontWeight: '600',
  },
  statsContainer: {
    flexDirection: 'row',
    padding: 20,
    gap: 15,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  statNumber: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#4A90E2',
    marginBottom: 5,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  section: {
    padding: 20,
    paddingTop: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
  },
  addFriendButton: {
    backgroundColor: '#fff',
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  addFriendIcon: {
    fontSize: 24,
  },
  uploadButton: {
    backgroundColor: '#4A90E2',
    padding: 20,
    borderRadius: 15,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  uploadButtonDisabled: {
    backgroundColor: '#A0C4E8',
  },
  uploadButtonIcon: {
    fontSize: 24,
    marginRight: 10,
  },
  uploadButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    marginTop: 10,
  },
  myPhotosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  myPhotoThumb: {
    width: '30%',
    aspectRatio: 1,
    margin: '1.5%',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#e0e0e0',
  },
  myPhotoImage: {
    width: '100%',
    height: '100%',
  },
});