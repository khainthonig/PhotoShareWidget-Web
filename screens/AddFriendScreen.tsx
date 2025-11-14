import React, { useState } from 'react';
import { View, Text, TextInput, Alert, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { collection, query, where, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { useNavigation } from '@react-navigation/native';

export function AddFriendScreen() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const navigation = useNavigation<any>();
  const currentUser = auth.currentUser;

  const sendFriendRequest = async () => {
    if (!email.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập email');
      return;
    }

    if (email.toLowerCase() === currentUser?.email?.toLowerCase()) {
      Alert.alert('Lỗi', 'Bạn không thể kết bạn với chính mình');
      return;
    }

    setLoading(true);
    try {
      console.log('AddFriend: Searching for user with email:', email.toLowerCase());
      
      // Search for user by email
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', email.toLowerCase()));
      const querySnapshot = await getDocs(q);

      console.log('AddFriend: Found users:', querySnapshot.size);

      if (querySnapshot.empty) {
        Alert.alert('Không tìm thấy', 'Không có người dùng nào với email này');
        setLoading(false);
        return;
      }

      const targetUser = querySnapshot.docs[0];
      const targetUserData = targetUser.data();
      const targetUserId = targetUser.id;

      console.log('AddFriend: Target user found:', targetUserId);

      // Check if friend request already exists
      const requestsRef = collection(db, 'friendRequests');
      const existingRequest = query(
        requestsRef,
        where('fromUserId', '==', currentUser!.uid),
        where('toUserId', '==', targetUserId),
        where('status', '==', 'pending')
      );
      const existingSnapshot = await getDocs(existingRequest);

      console.log('AddFriend: Existing requests:', existingSnapshot.size);

      if (!existingSnapshot.empty) {
        Alert.alert('Đã gửi', 'Bạn đã gửi lời mời kết bạn cho người này rồi');
        setLoading(false);
        return;
      }

      // Get current user data
      console.log('AddFriend: Fetching current user data');
      const currentUserDoc = await getDocs(query(collection(db, 'users'), where('email', '==', currentUser!.email)));
      
      if (currentUserDoc.empty) {
        Alert.alert('Lỗi', 'Không tìm thấy thông tin của bạn');
        setLoading(false);
        return;
      }

      const currentUserData = currentUserDoc.docs[0].data();

      console.log('AddFriend: Creating friend request');

      // Create friend request
      const docRef = await addDoc(collection(db, 'friendRequests'), {
        fromUserId: currentUser!.uid,
        fromUserEmail: currentUser!.email,
        fromUserName: currentUserData.username || currentUser!.email,
        toUserId: targetUserId,
        toUserEmail: targetUserData.email,
        toUserName: targetUserData.username || targetUserData.email,
        status: 'pending',
        timestamp: serverTimestamp(),
      });

      console.log('AddFriend: Friend request created:', docRef.id);

      Alert.alert(
        '✅ Thành công', 
        `Đã gửi lời mời kết bạn đến ${targetUserData.username || targetUserData.email}!`,
        [
          {
            text: 'OK',
            onPress: () => {
              setEmail('');
              navigation.goBack();
            }
          }
        ]
      );
    } catch (error: any) {
      console.error('AddFriend: Error:', error);
      Alert.alert('❌ Lỗi', `Không thể gửi lời mời: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>👥 Thêm Bạn Bè</Text>
        <Text style={styles.subtitle}>Nhập email của người bạn muốn kết bạn</Text>
        
        <TextInput 
          style={styles.input} 
          placeholder="Email của bạn bè" 
          placeholderTextColor="#999"
          value={email} 
          onChangeText={setEmail} 
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
        
        <TouchableOpacity 
          style={[styles.button, loading && styles.buttonDisabled]} 
          onPress={sendFriendRequest}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Gửi Lời Mời</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.cancelButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.cancelText}>Hủy</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#f5f5f5',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    padding: 30,
  },
  title: { 
    fontSize: 32, 
    fontWeight: 'bold',
    textAlign: 'center', 
    marginBottom: 10,
    color: '#333',
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    color: '#666',
    marginBottom: 40,
  },
  input: { 
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    padding: 15, 
    marginBottom: 20, 
    borderRadius: 10,
    fontSize: 16,
  },
  button: {
    backgroundColor: '#4A90E2',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonDisabled: {
    backgroundColor: '#A0C4E8',
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  cancelButton: {
    marginTop: 15,
    alignItems: 'center',
    padding: 10,
  },
  cancelText: {
    color: '#999',
    fontSize: 16,
  },
});
