# Code With You v3.5 — Multi-Language CNPM Studio & iPadOS Native IDE

**Code With You v3.5** là môi trường lập trình hiện đại thiết kế theo ngôn ngữ **Borderless Apple Sequoia / Liquid Glass / Bento**, tối ưu cho sinh viên Công nghệ Phần mềm học trọn bộ **C/C++ DSA, Python, HTML/CSS/JS, React + TypeScript, Java OOP, C# .NET và SQLite Studio**, chạy mượt mà trên **iPadOS (Gen 10 / Gen 11 / Pro), iPhone, Desktop & Web PWA**.

---

## Điểm nổi bật trong phiên bản v3.5

### 1. Đa ngôn ngữ đầy đủ cho chương trình Công nghệ Phần mềm
- **SQL Studio Offline (`SQLite 3 WASM`)**:
  - Khung hiển thị chuyên biệt thay thế Terminal với **3 tab đàn hồi**: **Kết quả** (Data Grid lọc tìm kiếm, sắp xếp cột, chạm ô để copy, xuất CSV & Markdown), **Dữ liệu bảng** (duyệt nhanh mọi bảng/View không cần viết `SELECT *`), và **Diagram** (chuyển nhanh giữa **ER Diagram tương tác** kéo thả nối dây `PK (1) — FK (∞)`, xuất ảnh `.svg` và chế độ **Thẻ lưới Schema**).
  - Bật sẵn `PRAGMA foreign_keys = ON`, hỗ trợ đầy đủ **Khóa chính, Khóa ngoại, `CHECK`, `Trigger`, `View`, `Index`, CTE & Window Functions**, **Chạy đoạn bôi đen (Run Selection)**, và **Nhập / Xuất tệp `.sqlite` / `.db` thật**.
- **React + TypeScript (`.ts`, `.tsx`, `.jsx`)**:
  - Biên dịch 100% offline qua `sucrase` (lazy-loaded), hỗ trợ **`import './styles.css'`** có **CSS Hot-Reload**, tự động **`import` thư viện npm qua `esm.sh`** (`lucide-react`, `axios`, `dayjs`…), **Error Overlay** trực quan ngay trên Live Preview, và tự động chạy file `.ts` thuần ra **Console Worker** khi không có UI.
- **Java OOP (`.java`) & C# .NET (`.cs`)**:
  - Thực thi đa tệp OOP qua Cloud OpenJDK / .NET CoreCLR (Godbolt + tự động dự phòng Wandbox), xử lý chuẩn thứ tự Top-level statements (`CS8803`) & file-scoped `namespace`, **gạch chân đỏ chính xác đúng tệp & đúng dòng**, gợi ý tiếng Việt khi gặp lỗi `Scanner` / `Console.ReadLine()`, và hỗ trợ chấm tự động trong tab **Tests**.
- **Python 3 (`Pyodide WASM`) & C/C++ Pro (`Clang WASM Offline` + `Cloud GCC 14.2`)**:
  - Hỗ trợ C++17 / C++20 / C++23, `-DLOCAL` (`#include "debug.h"`), **ASan + UBSan**, **C++ Algorithm Visualizer (`#include "viz.h"`)**, **Stress Tester**, **STL Cheat Sheet Offline**, và **Cài đặt → Tải sẵn Cache Offline** (Clang WASM + SQLite 3 + React 18 · TS).

### 2. Phòng Luyện DSA (40 bài Offline) & Chế độ Thi thử (Contest Mode)
- **40 bài tập C++ phân loại theo 7 chuyên đề**: *Two Pointers & Sliding Window, Binary Search, Stack & Queue, Đệ quy & Toán, Quy hoạch động (DP), Đồ thị (Graph), Cây & Cấu trúc dữ liệu*.
- Tự nạp đề bài + Test mẫu + Test biên ẩn, chấm **AC / WA / TLE / RE / CE**, lưu **Streak Heatmap**, và **Chế độ Thi thử** (45p / 60p / 90p) kèm **Exam Lock** và **Bảng điểm S/A/B/C**.
- Công tắc gộp **Chế độ Phòng luyện DSA** trong **Cài đặt → Chung** giúp tắt gọn hoặc làm mờ các công cụ DSA khi muốn tập trung học các môn khác.

### 3. Trợ lý AI Pro (5 nhà cung cấp + Ngữ cảnh thông minh theo ngôn ngữ)
- **5 nhà cung cấp**: **Google Gemini**, **OpenRouter** (hỗ trợ model `:free` trực tiếp), **Groq**, **DeepSeek**, và **Custom OpenAI-Compatible** (Ollama / LM Studio / API riêng).
- **Quick Actions thích ứng theo ngôn ngữ**: Tự chuyển thẻ hành động nhanh đúng chuyên môn cho **C/C++ DSA** (Big-O, 5 Test biên, Auto-Fix tới AC), **Java OOP & SOLID**, **C# LINQ & .NET**, **SQL JOIN/Index/3NF**, và **React Hooks & TypeScript**, tự đính kèm tệp liên quan cùng thư mục.

### 4. Bảo mật 4 lớp & GitHub Source Control
- **Live Preview Sandbox Isolation**: Tách origin `<iframe>` (loại bỏ `allow-same-origin`), giao tiếp CSS Hot-Reload & Scroll Sync qua `postMessage` có kiểm tra nguồn chặt chẽ.
- **GitHub Pre-Push Secret Scanner**: Tự động phát hiện API Key, PAT, Private Key và tệp `.env`/`.pem`/`.key` trước khi Push, kèm nút bỏ chọn tệp rủi ro 1 chạm.
- **iOS Keychain Vault**: Lưu toàn bộ Gemini/AI API Key & GitHub PAT trong Keychain trên iPadOS và xóa bản lưu rõ trên `localStorage`.
- **Local Server Hardening**: Mặc định chỉ lắng nghe `127.0.0.1` (bật LAN bằng `LOCALCODE_ALLOW_LAN=1`), kiểm tra CORS/WebSocket `Origin`, chống Path Traversal và giới hạn cờ biên dịch an toàn.
- **GitHub Sync & 3-Way Merge Resolver**: Duyệt Repo, nhánh, Commit nguyên tử, AI Commit Message, Pull Request, GitHub Pages 1 chạm và giải quyết xung đột 3 chiều có **Local Snapshot** dự phòng.

### 5. Google Drive, Trình đọc PDF Slide & Stage Manager PiP
- **Google Drive tích hợp**: Sao lưu & khôi phục toàn bộ Workspace (tự đặt nhãn & dọn bản sao lưu cũ), mở trực tiếp tệp SQLite `.db`/`.sqlite`, CSV, tài liệu code, kho **Slide PDF** (cache offline cục bộ, nhớ trang, Bookmark) và bộ **Hình nền 4K**.
- **Trình đọc PDF & Đa nhiệm Stage Manager PiP**: 3 chế độ đọc (`Sáng` / `Sepia` / `Tối`), nút `< Drive` quay nhanh, thanh công cụ popup Liquid Glass, thu nổi PiP cho cả **Console & Tests**, **PDF Slide**, **Live Preview** và **Markdown Preview** (lưu vị trí & độ mờ).

### 6. Giao diện Liquid Glass, VisionOS 3D Tilt & iPadOS Native
- **12 chủ đề Sáng/Tối + 7 Accent Colors + Hình nền động Living Sky & Chủ đề Lễ hội (Noel / Tết)** + **VisionOS 3D Micro-Tilt** & **Frosted Film Grain** + 3 mật độ bố cục (**Bento · Compact · VS Code vuông sắc nét**).
- **Đồng bộ Liquid Glass toàn diện**: Menu chuột phải Monaco Editor (`Peek >`), bảng lệnh `F1`, Spotlight `⌘P`, popup **+ Tạo mới** (portaled), thanh công cụ `⋯` trong SQL Studio & Tests, sóng chuyển Theme lan tròn, tab Editor trượt mượt, Split Curtain co giãn 2 chiều, Dynamic Island + pháo hoa AC 100%, và Focus Chronograph Timer.
- **Tối ưu tối đa cho iPadOS**: Thanh phím nhanh cảm ứng đổi tự động theo ngôn ngữ (C++, Python, Java, C#, SQL, React/TS), cây **Outline** cho mọi ngôn ngữ, **Monaco Autocomplete**, cùng cầu nối Swift Native (Capacitor 6: `UIInputAccessoryView`, Magic Keyboard, CoreHaptics, iOS Files, CoreSpotlight, Touch/Face ID, Camera OCR).

---

## Cài đặt & Chạy phát triển

### 1. Chế độ Web / Standalone (Netlify & Trình duyệt)
```bash
npm --prefix client install
npm --prefix client run dev
```
Mở `http://localhost:5173` để sử dụng ngay (IndexedDB Workspace + Offline Clang/Pyodide/SQLite/Sucrase + Cloud GCC/OpenJDK/.NET).

### 2. Chế độ Local Hybrid (Windows Backend)
```bash
npm install
npm run dev
```
*(Mặc định lắng nghe `127.0.0.1`; nếu muốn truy cập từ iPad cùng Wi-Fi, đặt biến môi trường `LOCALCODE_ALLOW_LAN=1`.)*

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
Dự án iOS nằm trong `ios-app/` kèm workflow tự động tại `.github/workflows/` để build và đóng gói `.ipa` cho iPadOS.
