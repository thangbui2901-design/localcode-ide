# Code With You v3.0 — C/C++ DSA Studio & iPadOS Native IDE

**Code With You v3.0** là môi trường lập trình hiện đại thiết kế theo ngôn ngữ **Borderless Apple Sequoia / Craft / Bento**, tối ưu chuyên sâu cho học **C/C++ DSA, lập trình thi đấu** và code mượt mà trên **iPadOS (Gen 10 / Gen 11 / Pro), iPhone, Desktop & Web PWA**.

---

## Điểm nổi bật trong phiên bản v3.0

### 1. C/C++ Pro Core & Luyện DSA Toàn Diện
- **Hồ sơ biên dịch chuyên sâu**: Hỗ trợ chuẩn C++17 / C++20 / C++23, bật/tắt `-DLOCAL`, cảnh báo `-Wall -Wextra`, tùy chỉnh giới hạn TLE (`Time Limit`).
- **Debug Header tích hợp (`#include "debug.h"`)**: In nhanh `vector`, `pair`, `map`, `set`, ma trận 2D khi bật `-DLOCAL` mà không ảnh hưởng output khi nộp bài.
- **C++ Algorithm Visualizer (`#include "viz.h"`)**: Mô phỏng trực quan từng bước cho **Mảng (Array)**, **Bảng DP 2D (Matrix)** và **Đồ thị (BFS / DFS / Dijkstra)** với thanh điều khiển tua tiến/lùi.
- **C++ Stress Tester**: Chạy tự động `gen.cpp → brute.cpp vs main.cpp` (20 / 50 / 100 test) để săn test biên làm sai đầu tiên và lưu thẳng vào tab **Tests**.
- **C++ STL & DSA Cheat Sheet (Offline)**: Tra cứu tức thì cú pháp, Big-O và mẹo thực chiến cho `vector`, `set`, `map`, `priority_queue`, `stack/queue`, `<algorithm>`, `bitset`... kèm nút chèn thẳng vào Editor.
- **Tùy chọn bật/tắt chế độ Phòng luyện DSA**: Công tắc gộp duy nhất trong **Cài đặt → Chung** giúp ẩn toàn bộ công cụ luyện DSA (Arena, Streak, Stress, Viz, STL) khi muốn không gian IDE tối giản.

### 2. Phòng Luyện DSA (40 bài Offline) & Chế độ Thi thử (Contest Mode)
- **40 bài tập C++ phân loại theo 7 chuyên đề**: *Two Pointers & Sliding Window, Binary Search, Stack & Queue, Đệ quy & Toán, Quy hoạch động (DP), Đồ thị (Graph), Cây & Cấu trúc dữ liệu*.
- **Tự nạp đề bài Markdown + Test mẫu + Test biên ẩn** vào **Problem Notes** & tab **Tests**, tự chấm **AC / WA / TLE / RE / CE** và lưu lịch sử chuỗi ngày học (**Streak Heatmap**).
- **Chế độ Thi thử (Contest Mode)**:
  - Chọn đề thi **Tốc độ 45p (3 bài)**, **Chuẩn 60p (3 bài)** hoặc **Olympic 90p (4 bài)** với bộ lọc ưu tiên bài chưa AC và đa dạng chủ đề.
  - **Thanh HUD trực tiếp** trên đầu Editor: chuyển nhanh bài `A · B · C · D`, đồng hồ đếm ngược, tự động ghi nhận AC & số lần nộp khi bấm **Run All**.
  - **Khóa giờ thi (Exam Lock)**: Tự động khóa Trợ lý AI, Gợi ý và Phân tích lời giải cho tới khi nộp bài hoặc hết giờ.
  - **Bảng điểm & Xếp hạng (S / A / B / C)**: Tổng hợp điểm số, độ chính xác, penalty ICPC và nút xem lại phân tích từng bài.

### 3. Trợ lý AI Pro (Đa nhà cung cấp + Auto-Fix tới AC)
- **5 nhà cung cấp linh hoạt**: **Google Gemini**, **OpenRouter** (hỗ trợ danh sách model `:free` trực tiếp & tự động chuyển `openrouter/free`), **Groq**, **DeepSeek**, và **Custom OpenAI-Compatible** (Ollama / LM Studio / API riêng).
- **Chế độ tự sửa vòng lặp (Auto-Fix Loop tới AC)**: AI phân tích test sai (WA / TLE / CE), tự đề xuất bản vá, chạy thử bộ Test Case thực tế và mở **Diff Studio** để duyệt trước khi áp dụng.
- **Hành động nhanh DSA Coach**: Phân tích Big-O & Max N, tự sinh 5 test biên hiểm nạp thẳng vào tab Tests, tự thêm `#include "viz.h"` để minh họa thuật toán.

### 4. GitHub Source Control & 3-Way Merge Conflict Resolver
- **Đồng bộ GitHub trực tiếp (không cần Terminal)**: Duyệt Repo, chuyển/tạo nhánh, chọn phạm vi thư mục (`Scope`), Commit nhiều tệp nguyên tử, **Gợi ý Commit Message bằng AI**, xem Diff xanh/đỏ, quản lý **Pull Request** và đăng web tĩnh **GitHub Pages 1 chạm**.
- **Giải quyết Conflict 3 chiều (3-Way Merge Resolver)**: Khi Pull hoặc Push gặp xung đột (`REMOTE_AHEAD`), tự so sánh `(Base · Máy · GitHub)`, tự gộp sạch các đoạn không trùng lặp và hiển thị từng đoạn xung đột để chọn 1 chạm (**Giữ bản máy · Lấy GitHub · Giữ cả hai · Sửa tay**), luôn tự chụp **Local Snapshot** an toàn trước khi áp dụng.

### 5. Giao diện Borderless Sequoia, Focus Chronograph & iPadOS Swift Native
- **12 giao diện Sáng/Tối + 7 Accent Colors + Hình nền động & Chủ đề Lễ hội (Noel / Tết)** kèm hiệu ứng **Splash Screen** thiết kế riêng.
- **Focus Chronograph Timer**: Đồng hồ mặt kính 60 vạch chia, dự báo giờ kết thúc, đồng hồ bấm giờ ghi **Lap** và âm báo hoàn tất.
- **Dynamic Island Toast**: Thông báo nổi dạng viên thuốc kính Obsidian tương phản rõ trên mọi nền sáng/tối.
- **iPadOS Native Swift Bridge (Capacitor 6)**: Thanh phím lập trình Native (`UIInputAccessoryView`), phím tắt Magic Keyboard (`UIKeyCommand`), haptics CoreHaptics, đồng bộ tệp iOS Files, tìm kiếm **CoreSpotlight**, khóa bảo mật **Touch ID / Face ID** (`LocalAuthentication`) và quét đề bài qua Camera OCR.

---

## Cài đặt & Chạy phát triển

### 1. Chế độ Web / Standalone (Netlify & Trình duyệt)
```bash
npm --prefix client install
npm --prefix client run dev
```
Mở `http://localhost:5173` để sử dụng ngay ở chế độ Standalone (lưu Workspace trên IndexedDB + biên dịch C/C++/Python qua Cloud Compiler).

### 2. Chế độ Local Hybrid (Windows Backend + GCC/G++ & Python cục bộ)
```bash
npm install
npm run dev
```
Tự động kết nối backend cục bộ dùng `g++`, `gcc`, `python3`, `clangd` cài sẵn trên máy.

### 3. Build bản Production
```bash
npm --prefix client run build
```
Thư mục xuất bản nằm tại `client/dist`.

### 4. Triển khai lên Netlify
- **Base directory**: `client`
- **Build command**: `npm run build`
- **Publish directory**: `dist`

### 5. Build ứng dụng iPadOS / iOS (`.ipa` qua Capacitor)
Dự án iOS nằm trong `ios-app/` kèm workflow tự động tại `.github/workflows/` để build và đóng gói `.ipa` trực tiếp cho iPadOS.
