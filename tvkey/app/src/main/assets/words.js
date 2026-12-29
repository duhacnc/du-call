// Vốn từ khởi đầu: các câu thông dụng. Máy học thêm từ những gì người dùng gõ.
const SEED = `
xin chào bạn|chào anh|chào chị|chào em|bạn khỏe không|mình khỏe cảm ơn bạn|cảm ơn bạn nhiều|cảm ơn anh chị|xin lỗi vì đã làm phiền
không có gì đâu|được rồi nhé|đồng ý với bạn|hẹn gặp lại|chúc ngủ ngon|chúc mừng sinh nhật|chúc mừng năm mới|chúc bạn một ngày tốt lành
hôm nay là thứ hai|ngày mai mình đi làm|hôm qua trời mưa to|bây giờ là mấy giờ|buổi sáng|buổi trưa ăn cơm chưa|buổi chiều|buổi tối nay rảnh không
tôi đang ở nhà|mình sẽ đến ngay|anh đang trên đường|em sắp tới nơi|đợi mình một chút|khi nào bạn về|bao giờ xong việc|để mình xem lại đã
gọi cho tôi nhé|nhắn tin sau|gửi địa chỉ cho mình|số điện thoại của bạn|số tài khoản ngân hàng|chuyển khoản rồi nhé|thanh toán tiền mặt
giá bao nhiêu tiền|đơn hàng đã giao|khách chưa nhận hàng|phí vận chuyển|công ty mình|khách hàng thân mến|sản phẩm mới|chất lượng tốt|giảm giá hôm nay
vui lòng kiểm tra giúp|xác nhận lại thông tin|liên hệ với chúng tôi|trân trọng kính chào|kính gửi quý khách|báo cáo công việc|họp lúc chín giờ
gia đình|bố mẹ|con trai|con gái|anh em|bạn bè|người yêu|thương nhớ|yêu em nhiều lắm|vợ chồng|ông bà|thầy cô|học sinh|sinh viên|trường học
đi chơi|đi ăn|đi ngủ|đi học|đi làm|về quê|du lịch|cà phê|trà sữa|phở bò|bún chả|bánh mì|nước uống|ngon quá|đẹp quá|vui quá|mệt quá|bận lắm
Việt Nam|Hà Nội|Đà Nẵng|Sài Gòn|Thành phố Hồ Chí Minh|đường phố|quận huyện|phường xã|tỉnh thành
tiếng Việt|bàn phím|điện thoại|máy tính|ứng dụng|tin nhắn|hình ảnh|video|mạng yếu quá|mật khẩu|đăng nhập|cài đặt|cập nhật|tải về|chia sẻ
thời gian|công việc|vấn đề|giải quyết|quan trọng|cần thiết|có thể|không thể|phải làm sao|như thế nào|tại sao|bởi vì|cho nên|tuy nhiên|nhưng mà|hoặc là|nếu như|thì thôi
muốn|biết|hiểu|nghĩ|nói|làm|xem|nghe|đọc|viết|mua|bán|gửi|nhận|trả|lấy|đặt|chờ|tìm|giúp|hỏi|quên|nhớ|thích|ghét|mong|hứa|tặng|mượn
một hai ba bốn năm sáu bảy tám chín mười trăm nghìn triệu tỷ|đầu tiên|cuối cùng|tất cả|mọi người|ai đó|cái gì|ở đâu|bên kia|trước đây|sau này
`;
