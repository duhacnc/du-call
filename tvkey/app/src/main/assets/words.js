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
là|của|và|có|không|một|những|được|trong|cho|này|với|các|đã|để|khi|người|như|nhiều|đến|ra|thì|tôi|bạn|mình|anh|chị|em|ông|bà|nào|đó|gì|sao|rất|lắm|cũng|vẫn|còn|đang|sẽ|vừa|mới|lại|nữa|hơn|nhất|ít
ở|tại|từ|về|lên|xuống|vào|ngoài|trên|dưới|giữa|bên|cạnh|sau|trước|gần|xa|đây|kia|đấy|nay|mai|qua|tuần|tháng|năm|ngày|giờ|phút|giây|sáng|trưa|chiều|tối|đêm
tốt|xấu|đẹp|to|nhỏ|lớn|bé|cao|thấp|dài|ngắn|nhanh|chậm|nóng|lạnh|mát|ấm|khô|ướt|sạch|bẩn|dễ|khó|vui|buồn|giận|sợ|lo|yên|ổn|khỏe|ốm|đau|mệt|đói|khát|no
ăn|uống|ngủ|thức|dậy|đứng|ngồi|nằm|chạy|đi|đến|về|ra|vào|mở|đóng|bật|tắt|gọi|nhắn|bấm|chạm|kéo|đẩy|cầm|mang|đem|cất|để|đặt|treo|thay|đổi|sửa|xóa|thêm|bớt|chọn|lưu|dán|chép
nhà|cửa|phòng|bếp|tầng|lầu|sân|vườn|đường|ngõ|hẻm|ngách|phố|làng|xóm|thôn|xã|huyện|tỉnh|chợ|siêu|thị|cửa hàng|quán|tiệm|bệnh viện|trường|công ty|văn phòng|kho|bến|ga|sân bay
giao|hàng|đơn|khách|ship|shipper|cod|zalo|grab|momo|facebook|youtube|tiktok|shopee|lazada|tiki|viettel|post|ghn|ghtk|jt|express|địa chỉ|số nhà|chung cư|tòa nhà|bảo vệ|lễ tân|bấm chuông|trước cửa|gọi lại|không nghe máy|hẹn lại|giao lại|giao thành công|giao không thành công|ký nhận|hoàn hàng|bom hàng|thu hộ|tiền mặt|chuyển khoản|đã thanh toán|chưa thanh toán|còn nợ|trả nợ|ghi nợ|sổ nợ|công nợ|đối soát|kiện hàng|bưu cục|bưu tá|vận đơn|mã đơn|tiền ship|phí ship|tiền hàng|tiền cọc|tiền thu|tiền thối|tiền lẻ|tiền chẵn
nghìn|ngàn|triệu|tỷ|đồng|đô|rưỡi|chục|trăm|mươi|lẻ|linh|bao nhiêu|mấy|vài|nhiều|ít|hết|xong|rồi|chưa|đâu|nhé|nha|nhỉ|nhá|ạ|dạ|vâng|ừ|ờ|ok|oke|okay|haha|hihi|hehe
tôi|ta|chúng ta|chúng tôi|họ|nó|ai|gì|nào|sao|đâu|bao giờ|bao lâu|mấy giờ|thế nào|làm sao|vì sao|tại sao|ở đâu|của ai|cái gì|con gì|người nào|khi nào|lúc nào|chỗ nào
và|với|hay|hoặc|nhưng|mà|nên|vì|do|nếu|thì|dù|tuy|để|cho|của|bởi|rằng|là|thì|mới|đã|đang|sẽ|vừa|sắp|từng|luôn|hay|thường|đôi khi|thỉnh thoảng|không bao giờ|lúc nào cũng
học|dạy|biết|hiểu|nhớ|quên|nghĩ|tin|hy vọng|mong|muốn|cần|phải|nên|được|bị|cho|giúp|nhờ|hỏi|trả lời|kể|nói chuyện|trò chuyện|gặp|thăm|chào|tạm biệt|cảm ơn|xin lỗi|xin phép|làm ơn|mời|chúc|thương|yêu|nhớ|ghét|thích
xe|xe máy|ô tô|xe buýt|xe tải|xe đạp|taxi|tàu|máy bay|đường bộ|đường sắt|xăng|dầu|lốp|bánh|phanh|còi|đèn|biển số|bằng lái|giấy tờ|căn cước|hộ khẩu|hợp đồng|hóa đơn|biên lai|phiếu
cơm|phở|bún|miến|cháo|xôi|bánh|chè|kem|thịt|cá|tôm|cua|trứng|rau|củ|quả|trái cây|cam|chuối|táo|nho|xoài|dưa|nước|bia|rượu|sữa|trà|cà phê|đường|muối|tiêu|ớt|tỏi|hành
áo|quần|váy|giày|dép|mũ|nón|túi|ví|đồng hồ|kính|khẩu trang|găng tay|tất|khăn|chăn|gối|màn|đèn|quạt|tủ|bàn|ghế|giường|bếp|nồi|chảo|bát|đĩa|đũa|thìa|ly|cốc|chai|hộp|thùng|bao|gói|túi
mưa|nắng|gió|bão|lũ|sương|mây|trời|đất|núi|sông|biển|hồ|ao|rừng|cây|hoa|lá|cỏ|chim|chó|mèo|gà|vịt|heo|bò|trâu|dê|ngựa
`;
