# PhotoShareWidget - Social Photo Sharing App

## Mô hình mới - Social Feed với Friend System

Ứng dụng giờ hoạt động như một mạng xã hội mini:
- **Upload tự do**: Đăng ảnh không cần chọn người nhận
- **Feed tự động**: Bạn bè của bạn sẽ tự động thấy ảnh bạn đăng
- **Xem ảnh bạn bè**: Bạn sẽ thấy ảnh từ tất cả bạn bè trong feed
- **Hệ thống kết bạn**: Gửi lời mời kết bạn qua email, chấp nhận/từ chối trong app

## Tính năng mới: Hệ thống bạn bè

### 1. Gửi lời mời kết bạn
- Nhấn nút "👥+" trên màn hình chính
- Nhập email của người muốn kết bạn
- Hệ thống tìm kiếm user và gửi lời mời

### 2. Nhận & quản lý lời mời
- Tab "Thông báo" (🔔) hiển thị tất cả lời mời kết bạn
- Xem thông tin người gửi (tên, email, thời gian)
- Chấp nhận hoặc từ chối lời mời
- Khi chấp nhận: tự động thêm vào danh sách bạn bè của cả hai

### 3. Realtime updates
- Lời mời hiển thị ngay lập tức
- Không cần refresh
- Badge thông báo (có thể thêm sau)

## Cách hoạt động:

### Đăng ảnh
- Chọn ảnh từ thư viện
- Upload lên Cloudinary
- Lưu vào Firestore với `senderId`
- Tất cả bạn bè sẽ thấy trong feed của họ

### Xem ảnh bạn bè
- Lấy danh sách bạn bè từ Firestore
- Query tất cả ảnh có `senderId` thuộc danh sách bạn bè
- Hiển thị theo thời gian mới nhất với tên người đăng

### Thêm bạn bè
1. User A nhập email của User B
2. Hệ thống tìm User B trong Firestore
3. Tạo friend request document
4. User B thấy thông báo ở tab Notifications
5. User B chấp nhận → cả hai trở thành bạn bè
6. User B từ chối → xóa friend request

## Firestore Structure:

### Collection: `photos`
```json
{
  "imageUrl": "https://cloudinary.com/...",
  "senderId": "user_uid",
  "timestamp": serverTimestamp()
}
```

### Collection: `users`
```json
{
  "username": "Tên người dùng",
  "email": "email@example.com",
  "friends": [
    { 
      "uid": "friend_uid", 
      "username": "Tên bạn",
      "email": "friend@email.com"
    }
  ]
}
```

### Collection: `friendRequests` (MỚI)
```json
{
  "fromUserId": "sender_uid",
  "fromUserEmail": "sender@email.com",
  "fromUserName": "Sender Name",
  "toUserId": "receiver_uid",
  "toUserEmail": "receiver@email.com",
  "toUserName": "Receiver Name",
  "status": "pending",
  "timestamp": serverTimestamp()
}
```

## Các tính năng:

✅ **Upload ảnh tự do** - Không cần chọn người nhận
✅ **Feed realtime** - Cập nhật tự động khi có ảnh mới
✅ **Xem ảnh bạn bè** - Tất cả ảnh từ bạn bè hiển thị trong feed
✅ **Hiển thị người đăng** - Mỗi ảnh có tên người đăng
✅ **Grid ảnh của bản thân** - Xem 6 ảnh gần nhất của bạn
✅ **Gửi lời mời kết bạn** - Tìm kiếm bằng email
✅ **Nhận & xử lý lời mời** - Chấp nhận/từ chối trong app
✅ **Tab thông báo** - Xem tất cả friend requests
✅ **Thống kê** - Số ảnh đã đăng và số bạn bè
✅ **Giao diện đẹp** - UI hiện đại với màu xanh dương chủ đạo
✅ **Loading states** - ActivityIndicator khi upload/load
✅ **Empty states** - Hiển thị thông báo khi chưa có dữ liệu

## Cách chạy:

```bash
# Cài đặt dependencies
npm install

# Chạy trên Android
npm run android

# Chạy trên iOS  
npm run ios

# Chạy trên web
npm start
```

## Setup Firebase & Cloudinary:

1. **Firebase**: Cập nhật `firebaseConfig.ts` với config của bạn
2. **Cloudinary**: Cập nhật `app.json` → `extra`:
   ```json
   "extra": {
     "CLOUDINARY_CLOUD_NAME": "your_cloud_name",
     "CLOUDINARY_UPLOAD_PRESET": "your_upload_preset"
   }
   ```

## Test với nhiều user:

1. Tạo 2+ tài khoản trong app (ví dụ: userA@test.com, userB@test.com)
2. Đăng nhập với User A:
   - Nhấn nút "👥+" 
   - Nhập email của User B
   - Gửi lời mời
3. Đăng xuất và đăng nhập với User B:
   - Vào tab "Thông báo" (🔔)
   - Thấy lời mời từ User A
   - Chấp nhận lời mời
4. Giờ cả hai là bạn bè:
   - User A đăng ảnh → User B thấy trong feed
   - User B đăng ảnh → User A thấy trong feed

## Firestore Security Rules (Khuyến nghị):

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read: if true;
      allow write: if request.auth.uid == userId;
    }
    
    match /photos/{photoId} {
      allow read: if true;
      allow create: if request.auth != null;
      allow update, delete: if request.auth.uid == resource.data.senderId;
    }
    
    match /friendRequests/{requestId} {
      allow read: if request.auth.uid == resource.data.fromUserId 
                  || request.auth.uid == resource.data.toUserId;
      allow create: if request.auth.uid == request.resource.data.fromUserId;
      allow update, delete: if request.auth.uid == resource.data.toUserId;
    }
  }
}
```


