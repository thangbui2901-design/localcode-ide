export type DsaTopicId =
  | 'two-pointers'
  | 'binary-search'
  | 'stack-queue'
  | 'recursion-math'
  | 'dp'
  | 'graph'
  | 'tree-ds';

export type DsaDifficulty = 'easy' | 'medium' | 'hard';

export interface DsaArenaTestCase {
  name: string;
  input: string;
  expectedOutput: string;
  isEdgeCase?: boolean;
}

export interface DsaArenaProblem {
  id: string;
  code: string;
  fileName: string;
  title: string;
  topic: DsaTopicId;
  difficulty: DsaDifficulty;
  targetComplexity: string;
  timeLimitMs: number;
  tags: string[];
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string[];
  tests: DsaArenaTestCase[];
  hints: string[];
  editorial: string;
  starterCode: string;
}

export const DSA_TOPICS: Array<{
  id: DsaTopicId;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
}> = [
  {
    id: 'two-pointers',
    titleVi: 'Mảng & 2 Con Trỏ',
    titleEn: 'Arrays & Two Pointers',
    subtitleVi: 'Sliding Window, Kadane, Prefix Sum'
  },
  {
    id: 'binary-search',
    titleVi: 'Tìm kiếm nhị phân',
    titleEn: 'Binary Search',
    subtitleVi: 'Lower/Upper Bound & Chặt nhị phân đáp án'
  },
  {
    id: 'stack-queue',
    titleVi: 'Stack, Queue & Heap',
    titleEn: 'Stack, Queue & Heap',
    subtitleVi: 'Monotonic Stack, Deque, Priority Queue'
  },
  {
    id: 'recursion-math',
    titleVi: 'Quay lui & Số học',
    titleEn: 'Backtracking & Math',
    subtitleVi: 'ModPow, Sàng nguyên tố, Tổ hợp, N-Queens'
  },
  {
    id: 'dp',
    titleVi: 'Quy hoạch động (DP)',
    titleEn: 'Dynamic Programming',
    subtitleVi: 'Knapsack, LIS, LCS, Edit Distance, Grid DP'
  },
  {
    id: 'graph',
    titleVi: 'Đồ thị (BFS / DFS / Dijkstra)',
    titleEn: 'Graphs',
    subtitleVi: 'Liên thông, Đường đi ngắn nhất, Topo, Hai phía'
  },
  {
    id: 'tree-ds',
    titleVi: 'Cây, DSU & Fenwick',
    titleEn: 'Trees, DSU & BIT',
    subtitleVi: 'Union-Find, Kruskal MST, BIT, Tree Diameter'
  }
];

const CPP_BASE = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    return 0;
}
`;

export const DSA_ARENA_PROBLEMS: DsaArenaProblem[] = [
  // ===================== 1. MẢNG & 2 CON TRỎ (6) =====================
  {
    id: 'tp-01',
    code: 'DSA-01',
    fileName: 'arena_01_two_sum.cpp',
    title: 'Hai số có tổng bằng S (Mảng tăng dần)',
    topic: 'two-pointers',
    difficulty: 'easy',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['Two Pointers', 'Array'],
    statement:
      'Cho mảng số nguyên `a` gồm `N` phần tử đã được sắp xếp tăng dần (đánh số từ 1) và một số nguyên `S`. Hãy tìm hai vị trí `i < j` sao cho `a[i] + a[j] == S`. Nếu có nhiều cặp thỏa mãn, in cặp có `i` nhỏ nhất; nếu không tồn tại, in `-1`.',
    inputFormat: 'Dòng 1: hai số nguyên `N` và `S`.\nDòng 2: `N` số nguyên tăng dần `a[1..N]`.',
    outputFormat: 'Hai chỉ số `i j` (1-indexed), hoặc `-1`.',
    constraints: ['2 ≤ N ≤ 2×10^5', '-10^9 ≤ a[i] ≤ 10^9', '-2×10^9 ≤ S ≤ 2×10^9'],
    tests: [
      { name: 'Sample #1', input: '5 9\n1 2 4 5 8', expectedOutput: '1 5' },
      { name: 'Sample #2', input: '4 10\n1 3 5 8', expectedOutput: '-1' },
      { name: 'Edge: Số âm', input: '5 -3\n-10 -5 -2 2 7', expectedOutput: '1 5', isEdgeCase: true },
      { name: 'Edge: Trùng giá trị', input: '4 6\n1 3 3 9', expectedOutput: '2 3', isEdgeCase: true }
    ],
    hints: [
      'Đặt 2 con trỏ `l = 1` ở đầu mảng và `r = N` ở cuối mảng.',
      'Nếu `a[l] + a[r] < S` thì cần tăng tổng → `l++`. Nếu `> S` thì giảm tổng → `r--`.',
      'Dùng `long long` khi cộng `a[l] + a[r]` để tránh tràn số 32-bit.'
    ],
    editorial:
      'Vì mảng đã tăng dần, kỹ thuật 2 con trỏ ngược chiều loại bỏ ít nhất 1 phần tử ở mỗi bước nên độ phức tạp đúng O(N) thời gian và O(1) bộ nhớ phụ.',
    starterCode: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    long long s;
    if (!(cin >> n >> s)) return 0;
    vector<long long> a(n + 1);
    for (int i = 1; i <= n; ++i) cin >> a[i];

    // TODO: Dùng 2 con trỏ l = 1, r = n tìm a[l] + a[r] == s

    return 0;
}
`
  },
  {
    id: 'tp-02',
    code: 'DSA-02',
    fileName: 'arena_02_longest_subarray_le_k.cpp',
    title: 'Đoạn con dài nhất có tổng ≤ K',
    topic: 'two-pointers',
    difficulty: 'easy',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['Sliding Window', 'Two Pointers'],
    statement:
      'Cho mảng `N` số nguyên dương `a[1..N]` và số nguyên `K`. Tìm độ dài lớn nhất của một đoạn con liên tiếp có tổng các phần tử không vượt quá `K`.',
    inputFormat: 'Dòng 1: `N` và `K`.\nDòng 2: `N` số nguyên dương `a[i]`.',
    outputFormat: 'Một số nguyên là độ dài lớn nhất tìm được.',
    constraints: ['1 ≤ N ≤ 2×10^5', '1 ≤ a[i] ≤ 10^9', '0 ≤ K ≤ 10^15'],
    tests: [
      { name: 'Sample #1', input: '6 10\n2 3 1 5 2 4', expectedOutput: '4' },
      { name: 'Sample #2', input: '4 3\n5 6 7 8', expectedOutput: '0' },
      { name: 'Edge: Toàn bộ mảng', input: '5 100\n10 20 30 15 25', expectedOutput: '5', isEdgeCase: true },
      { name: 'Edge: K = 0', input: '3 0\n1 2 3', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Vì mọi `a[i] > 0`, tổng đoạn `[l, r]` luôn đơn điệu tăng khi mở rộng `r`.',
      'Duyệt `r` từ `0` đến `n-1`, cộng `a[r]` vào `sum`. Trong khi `sum > K`, trừ `a[l]` và tăng `l`.',
      'Cập nhật `ans = max(ans, r - l + 1)`.'
    ],
    editorial:
      'Cửa sổ trượt (Sliding Window): mỗi phần tử được thêm vào `sum` đúng 1 lần và bỏ ra tối đa 1 lần → O(N). Nhớ dùng `long long` cho `sum` và `K`.',
    starterCode: CPP_BASE
  },
  {
    id: 'tp-03',
    code: 'DSA-03',
    fileName: 'arena_03_kadane.cpp',
    title: 'Tổng đoạn con liên tiếp lớn nhất (Kadane)',
    topic: 'two-pointers',
    difficulty: 'easy',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['Kadane', 'DP', 'Array'],
    statement:
      'Cho mảng `N` số nguyên (có thể âm, dương hoặc 0). Hãy tìm tổng lớn nhất của một đoạn con liên tiếp khác rỗng.',
    inputFormat: 'Dòng 1: số nguyên `N`.\nDòng 2: `N` số nguyên `a[1..N]`.',
    outputFormat: 'Tổng lớn nhất tìm được.',
    constraints: ['1 ≤ N ≤ 2×10^5', '-10^9 ≤ a[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '8\n-1 3 -2 5 3 -5 2 2', expectedOutput: '9' },
      { name: 'Edge: Toàn số âm', input: '4\n-5 -2 -8 -3', expectedOutput: '-2', isEdgeCase: true },
      { name: 'Edge: 1 phần tử', input: '1\n-1000000000', expectedOutput: '-1000000000', isEdgeCase: true },
      { name: 'Edge: Tràn int 32-bit', input: '3\n1000000000 1000000000 1000000000', expectedOutput: '3000000000', isEdgeCase: true }
    ],
    hints: [
      'Gọi `cur` là tổng lớn nhất kết thúc tại vị trí `i`: `cur = max(a[i], cur + a[i])`.',
      'Cẩn thận trường hợp toàn bộ mảng là số âm: khởi tạo `best = a[0]`, KHÔNG khởi tạo bằng `0`!',
      'Dùng `long long` cho cả `cur` và `best`.'
    ],
    editorial:
      'Thuật toán Kadane chạy 1 vòng duy nhất O(N), bộ nhớ O(1). Lỗi phổ biến nhất là khởi tạo `best = 0` khiến sai khi mảng toàn số âm.',
    starterCode: CPP_BASE
  },
  {
    id: 'tp-04',
    code: 'DSA-04',
    fileName: 'arena_04_count_pairs_lt_k.cpp',
    title: 'Đếm số cặp có tổng nhỏ hơn K',
    topic: 'two-pointers',
    difficulty: 'medium',
    targetComplexity: 'O(N log N)',
    timeLimitMs: 1000,
    tags: ['Sorting', 'Two Pointers'],
    statement:
      'Cho mảng `N` số nguyên `a[1..N]` và số nguyên `K`. Đếm số cặp chỉ số `(i, j)` với `1 ≤ i < j ≤ N` sao cho `a[i] + a[j] < K`.',
    inputFormat: 'Dòng 1: `N` và `K`.\nDòng 2: `N` số nguyên `a[i]`.',
    outputFormat: 'Số lượng cặp thỏa mãn.',
    constraints: ['1 ≤ N ≤ 2×10^5', '-10^9 ≤ a[i], K ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '5 7\n1 3 4 2 5', expectedOutput: '6' },
      { name: 'Sample #2', input: '4 2\n1 1 1 1', expectedOutput: '0' },
      { name: 'Edge: Số âm & trùng', input: '5 0\n-3 -2 -1 0 1', expectedOutput: '7', isEdgeCase: true },
      { name: 'Edge: N = 1', input: '1 10\n5', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Thứ tự cặp không phụ thuộc vị trí ban đầu → `sort(a.begin(), a.end())` trước.',
      'Đặt `l = 0, r = n - 1`. Nếu `a[l] + a[r] < K`, mọi phần tử `j` từ `l + 1` đến `r` đều ghép được với `l` → cộng `r - l` vào đáp án rồi `l++`.',
      'Đáp án có thể tới `N*(N-1)/2 ≈ 2×10^10` → bắt buộc dùng `long long`.'
    ],
    editorial:
      'Sắp xếp O(N log N) + 2 con trỏ O(N). Mỗi khi `a[l] + a[r] < K`, ta đếm cùng lúc `r - l` cặp hợp lệ.',
    starterCode: CPP_BASE
  },
  {
    id: 'tp-05',
    code: 'DSA-05',
    fileName: 'arena_05_container_water.cpp',
    title: 'Bể chứa nước lớn nhất (Container With Most Water)',
    topic: 'two-pointers',
    difficulty: 'medium',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['Two Pointers', 'Greedy'],
    statement:
      'Cho `N` vách ngăn dựng thẳng đứng tại các tọa độ `1..N`, vách thứ `i` có chiều cao `h[i]`. Chọn hai vách `i < j` sao cho diện tích nước chứa được `(j - i) * min(h[i], h[j])` là lớn nhất.',
    inputFormat: 'Dòng 1: `N`.\nDòng 2: `N` số nguyên không âm `h[1..N]`.',
    outputFormat: 'Diện tích nước lớn nhất.',
    constraints: ['2 ≤ N ≤ 2×10^5', '0 ≤ h[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '9\n1 8 6 2 5 4 8 3 7', expectedOutput: '49' },
      { name: 'Sample #2', input: '2\n1 1', expectedOutput: '1' },
      { name: 'Edge: Toàn 0', input: '4\n0 0 0 0', expectedOutput: '0', isEdgeCase: true },
      { name: 'Edge: Giá trị lớn', input: '3\n1000000000 1 1000000000', expectedOutput: '2000000000', isEdgeCase: true }
    ],
    hints: [
      'Bắt đầu từ hai đầu `l = 0, r = n - 1` (chiều rộng lớn nhất).',
      'Chiều cao bị giới hạn bởi `min(h[l], h[r])`. Nếu dịch vách CAO hơn vào trong thì chiều rộng giảm mà chiều cao không thể tăng!',
      'Do đó luôn dịch con trỏ ở phía có chiều cao THẤP hơn.'
    ],
    editorial:
      'Chứng minh tham lam: tại `(l, r)` với `h[l] <= h[r]`, mọi cặp `(l, k)` với `k < r` đều có diện tích nhỏ hơn hoặc bằng `(r - l) * h[l]`, nên loại bỏ `l` là hoàn toàn tối ưu. O(N).',
    starterCode: CPP_BASE
  },
  {
    id: 'tp-06',
    code: 'DSA-06',
    fileName: 'arena_06_merge_intervals.cpp',
    title: 'Gộp các đoạn chồng lấn (Merge Intervals)',
    topic: 'two-pointers',
    difficulty: 'medium',
    targetComplexity: 'O(N log N)',
    timeLimitMs: 1000,
    tags: ['Sorting', 'Intervals'],
    statement:
      'Cho `N` đoạn kín `[l_i, r_i]`. Hãy gộp tất cả các đoạn giao nhau (kể cả chạm đầu mút `r_a == l_b`) thành các đoạn rời nhau tối giản và in ra theo thứ tự tăng dần.',
    inputFormat: 'Dòng 1: `N`.\n`N` dòng tiếp theo: mỗi dòng hai số nguyên `l_i r_i`.',
    outputFormat: 'Dòng 1: số đoạn `K` sau khi gộp.\n`K` dòng tiếp theo: các đoạn `l r` tăng dần.',
    constraints: ['1 ≤ N ≤ 2×10^5', '-10^9 ≤ l_i ≤ r_i ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '4\n1 3\n2 6\n8 10\n15 18', expectedOutput: '3\n1 6\n8 10\n15 18' },
      { name: 'Sample #2 (Chạm mút)', input: '2\n1 4\n4 5', expectedOutput: '1\n1 5' },
      { name: 'Edge: Lồng nhau', input: '3\n1 10\n2 5\n3 7', expectedOutput: '1\n1 10', isEdgeCase: true }
    ],
    hints: [
      'Sắp xếp các đoạn theo `l_i` tăng dần.',
      'Duyệt từng đoạn: nếu đoạn hiện tại có `l <= merged.back().second`, cập nhật `merged.back().second = max(merged.back().second, r)`.',
      'Ngược lại đẩy đoạn mới vào `merged`.'
    ],
    editorial: 'Sort theo đầu trái O(N log N) rồi quét 1 lượt O(N). Nhớ lấy `max` cho đầu phải phòng trường hợp đoạn sau nằm gọn trong đoạn trước.',
    starterCode: CPP_BASE
  },

  // ===================== 2. TÌM KIẾM NHỊ PHÂN (6) =====================
  {
    id: 'bs-01',
    code: 'DSA-07',
    fileName: 'arena_07_count_occ.cpp',
    title: 'Đếm tần suất với Q truy vấn (Lower/Upper Bound)',
    topic: 'binary-search',
    difficulty: 'easy',
    targetComplexity: 'O((N + Q) log N)',
    timeLimitMs: 1000,
    tags: ['Binary Search', 'STL'],
    statement:
      'Cho mảng `N` số nguyên và `Q` truy vấn. Mỗi truy vấn cho một số `x`, hãy đếm xem `x` xuất hiện bao nhiêu lần trong mảng.',
    inputFormat: 'Dòng 1: `N` và `Q`.\nDòng 2: `N` số nguyên `a[i]`.\n`Q` dòng tiếp theo: mỗi dòng một số `x`.',
    outputFormat: '`Q` dòng, mỗi dòng là số lần xuất hiện của `x`.',
    constraints: ['1 ≤ N, Q ≤ 2×10^5', '-10^9 ≤ a[i], x ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '6 3\n4 1 2 4 4 2\n4\n2\n7', expectedOutput: '3\n2\n0' },
      { name: 'Edge: Toàn giống nhau', input: '5 2\n9 9 9 9 9\n9\n8', expectedOutput: '5\n0', isEdgeCase: true }
    ],
    hints: [
      'Sắp xếp mảng `a` tăng dần.',
      'Dùng `upper_bound(a.begin(), a.end(), x) - lower_bound(a.begin(), a.end(), x)`.',
      'In kết quả bằng `\'\\n\'` thay vì `endl` để không bị TLE.'
    ],
    editorial: 'Sau khi sort O(N log N), mỗi truy vấn chỉ mất O(log N) bằng cặp `lower_bound` / `upper_bound`.',
    starterCode: CPP_BASE
  },
  {
    id: 'bs-02',
    code: 'DSA-08',
    fileName: 'arena_08_eko_wood.cpp',
    title: 'Chặt gỗ EKO (Chặt nhị phân trên đáp án)',
    topic: 'binary-search',
    difficulty: 'medium',
    targetComplexity: 'O(N log maxH)',
    timeLimitMs: 1000,
    tags: ['Binary Search on Answer'],
    statement:
      'Có `N` cái cây với chiều cao `h[1..N]`. Bạn cần thu được ít nhất `M` mét gỗ bằng cách đặt lưỡi cưa ở độ cao nguyên `H` (mỗi cây cao hơn `H` sẽ cắt được `h[i] - H` mét). Tìm độ cao `H` LỚN NHẤT có thể.',
    inputFormat: 'Dòng 1: `N` và `M`.\nDòng 2: `N` số nguyên `h[i]`.',
    outputFormat: 'Độ cao `H` lớn nhất.',
    constraints: ['1 ≤ N ≤ 2×10^5', '1 ≤ M ≤ 2×10^9', '0 ≤ h[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '4 7\n20 15 10 17', expectedOutput: '15' },
      { name: 'Sample #2', input: '5 20\n4 42 40 26 46', expectedOutput: '36' },
      { name: 'Edge: Cần toàn bộ gỗ', input: '3 15\n5 5 5', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Hàm `wood(H)` nghịch biến theo `H`: `H` càng nhỏ thì gỗ thu được càng nhiều.',
      'Chặt nhị phân `lo = 0`, `hi = max(h)`. Với `mid`, nếu `wood(mid) >= M` thì lưu `ans = mid` và thử tăng `lo = mid + 1`.',
      'Tổng gỗ có thể vượt 32-bit → dùng `long long`.'
    ],
    editorial: 'Bài mẫu kinh điển của Binary Search on Answer: khoảng tìm kiếm `[0, 10^9]` chỉ cần tối đa 30 bước kiểm tra O(N).',
    starterCode: CPP_BASE
  },
  {
    id: 'bs-03',
    code: 'DSA-09',
    fileName: 'arena_09_split_array_k.cpp',
    title: 'Chia mảng thành K đoạn (Tổng lớn nhất nhỏ nhất)',
    topic: 'binary-search',
    difficulty: 'medium',
    targetComplexity: 'O(N log Sum)',
    timeLimitMs: 1000,
    tags: ['Binary Search on Answer', 'Greedy'],
    statement:
      'Cho mảng `N` số nguyên dương `a[1..N]` và số nguyên `K`. Hãy chia mảng thành đúng `K` đoạn con liên tiếp không rỗng sao cho tổng lớn nhất trong `K` đoạn là NHỎ NHẤT có thể.',
    inputFormat: 'Dòng 1: `N` và `K`.\nDòng 2: `N` số nguyên dương `a[i]`.',
    outputFormat: 'Giá trị nhỏ nhất của tổng đoạn lớn nhất.',
    constraints: ['1 ≤ K ≤ N ≤ 2×10^5', '1 ≤ a[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '5 3\n2 4 7 3 5', expectedOutput: '8' },
      { name: 'Sample #2', input: '5 2\n7 2 5 10 8', expectedOutput: '18' },
      { name: 'Edge: K = N', input: '4 4\n3 9 2 5', expectedOutput: '9', isEdgeCase: true },
      { name: 'Edge: K = 1', input: '3 1\n10 20 30', expectedOutput: '60', isEdgeCase: true }
    ],
    hints: [
      'Với một ngưỡng `limit`, ta có thể kiểm tra tham lam: nhét tối đa phần tử liên tiếp sao cho tổng ≤ `limit`, đếm số đoạn cần dùng.',
      'Nếu số đoạn cần dùng `<= K`, ta luôn có thể tách thêm để đủ đúng `K` đoạn → `limit` hợp lệ!',
      'Đặt `lo = max(a[i])`, `hi = sum(a[i])` (dùng `long long`).'
    ],
    editorial: 'Kiểm tra tham lam tốn O(N), chặt nhị phân trên `[max(a), sum(a)]` tốn ~45 bước → O(N log Sum).',
    starterCode: CPP_BASE
  },
  {
    id: 'bs-04',
    code: 'DSA-10',
    fileName: 'arena_10_aggressive_cows.cpp',
    title: 'Đàn bò hung dữ (Aggressive Cows)',
    topic: 'binary-search',
    difficulty: 'medium',
    targetComplexity: 'O(N log maxX)',
    timeLimitMs: 1000,
    tags: ['Binary Search on Answer', 'Greedy'],
    statement:
      'Có `N` chuồng nằm trên đường thẳng tại các tọa độ `x[1..N]` và `C` con bò. Hãy xếp `C` con bò vào `C` chuồng khác nhau sao cho khoảng cách nhỏ nhất giữa hai con bò bất kỳ là LỚN NHẤT.',
    inputFormat: 'Dòng 1: `N` và `C`.\nDòng 2: `N` số nguyên `x[i]`.',
    outputFormat: 'Khoảng cách nhỏ nhất lớn nhất có thể.',
    constraints: ['2 ≤ C ≤ N ≤ 10^5', '0 ≤ x[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '5 3\n1 2 8 4 9', expectedOutput: '3' },
      { name: 'Sample #2', input: '4 2\n0 10 20 100', expectedOutput: '100' },
      { name: 'Edge: Chuồng sát nhau', input: '3 3\n1 2 3', expectedOutput: '1', isEdgeCase: true }
    ],
    hints: [
      'Sắp xếp các tọa độ chuồng `x` tăng dần trước.',
      'Với khoảng cách thử `d`: đặt con bò đầu ở `x[0]`, sau đó cứ gặp chuồng đầu tiên có `x[i] - last >= d` thì đặt con tiếp theo.',
      'Nếu đặt được `>= C` con thì `d` hợp lệ → thử tăng `lo = mid + 1`.'
    ],
    editorial: 'Sort tọa độ + chặt nhị phân trên khoảng cách `d ∈ [0, x[n-1] - x[0]]`. Độ phức tạp O(N log maxX).',
    starterCode: CPP_BASE
  },
  {
    id: 'bs-05',
    code: 'DSA-11',
    fileName: 'arena_11_rotated_min.cpp',
    title: 'Tìm phần tử nhỏ nhất trong mảng xoay vòng',
    topic: 'binary-search',
    difficulty: 'medium',
    targetComplexity: 'O(log N)',
    timeLimitMs: 1000,
    tags: ['Binary Search'],
    statement:
      'Một mảng gồm `N` phần tử đôi một phân biệt ban đầu tăng dần, sau đó bị xoay vòng `k` lần (ví dụ `[4, 5, 6, 1, 2, 3]`). Tìm giá trị nhỏ nhất trong mảng bằng O(log N).',
    inputFormat: 'Dòng 1: `N`.\nDòng 2: `N` số nguyên đôi một phân biệt.',
    outputFormat: 'Giá trị nhỏ nhất trong mảng.',
    constraints: ['1 ≤ N ≤ 2×10^5', '-10^9 ≤ a[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '7\n4 5 6 7 0 1 2', expectedOutput: '0' },
      { name: 'Sample #2 (Chưa xoay)', input: '5\n1 2 3 4 5', expectedOutput: '1' },
      { name: 'Edge: N = 1', input: '1\n42', expectedOutput: '42', isEdgeCase: true },
      { name: 'Edge: Xoay 1 bước', input: '4\n2 3 4 1', expectedOutput: '1', isEdgeCase: true }
    ],
    hints: [
      'So sánh `a[mid]` với `a[hi]` (phần tử cuối của đoạn đang xét).',
      'Nếu `a[mid] > a[hi]`, phần tử nhỏ nhất chắc chắn nằm bên phải `mid` → `lo = mid + 1`.',
      'Ngược lại `a[mid] <= a[hi]`, phần tử nhỏ nhất nằm ở `mid` hoặc bên trái → `hi = mid`.'
    ],
    editorial: 'So sánh với phần tử cuối `a[hi]` chia mảng thành 2 nửa đơn điệu sạch sẽ. Kết thúc vòng `while (lo < hi)`, đáp án là `a[lo]`.',
    starterCode: CPP_BASE
  },
  {
    id: 'bs-06',
    code: 'DSA-12',
    fileName: 'arena_12_kth_mul_table.cpp',
    title: 'Số nhỏ thứ K trong bảng nhân N × M',
    topic: 'binary-search',
    difficulty: 'hard',
    targetComplexity: 'O(N log(N·M))',
    timeLimitMs: 1000,
    tags: ['Binary Search on Answer', 'Math'],
    statement:
      'Xét bảng nhân kích thước `N × M` trong đó ô `(i, j)` chứa giá trị `i × j` (`1 ≤ i ≤ N, 1 ≤ j ≤ M`). Tìm số nhỏ thứ `K` nếu liệt kê tất cả `N × M` số theo thứ tự không giảm.',
    inputFormat: 'Một dòng gồm ba số nguyên `N M K`.',
    outputFormat: 'Giá trị nhỏ thứ `K`.',
    constraints: ['1 ≤ N, M ≤ 10^5', '1 ≤ K ≤ N × M'],
    tests: [
      { name: 'Sample #1', input: '3 3 5', expectedOutput: '3' },
      { name: 'Sample #2', input: '2 3 6', expectedOutput: '6' },
      { name: 'Edge: Lớn hơn int', input: '50000 50000 2500000000', expectedOutput: '2500000000', isEdgeCase: true }
    ],
    hints: [
      'Đếm xem có bao nhiêu ô trong bảng có giá trị `<= x`.',
      'Ở hàng `i`, các số là `i, 2i, ..., M*i`, nên số phần tử `<= x` đúng bằng `min(M, x / i)`.',
      'Chặt nhị phân `x` trên `[1, N * M]` tìm `x` nhỏ nhất có `count(x) >= K`.'
    ],
    editorial: 'Tính `count(x)` chỉ mất O(min(N, M)) bằng phép chia nguyên từng hàng. Kết hợp chặt nhị phân trên `[1, N*M]` cho kết quả O(min(N,M) log(NM)).',
    starterCode: CPP_BASE
  },

  // ===================== 3. STACK, QUEUE & HEAP (6) =====================
  {
    id: 'sq-01',
    code: 'DSA-13',
    fileName: 'arena_13_valid_brackets.cpp',
    title: 'Kiểm tra dãy ngoặc hợp lệ',
    topic: 'stack-queue',
    difficulty: 'easy',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['Stack', 'String'],
    statement:
      'Cho `T` xâu chỉ gồm các ký tự ngoặc `( ) [ ] { }`. Với mỗi xâu, in `YES` nếu dãy ngoặc đóng mở đúng thứ tự, ngược lại in `NO`.',
    inputFormat: 'Dòng 1: số bộ test `T`.\n`T` dòng tiếp theo: mỗi dòng một xâu ngoặc.',
    outputFormat: '`T` dòng, mỗi dòng `YES` hoặc `NO`.',
    constraints: ['1 ≤ T ≤ 100', '1 ≤ |S| ≤ 10^5'],
    tests: [
      { name: 'Sample #1', input: '4\n()[]{}\n([{}])\n(]\n(((', expectedOutput: 'YES\nYES\nNO\nNO' },
      { name: 'Edge: Bắt đầu bằng đóng', input: '2\n]\n}{', expectedOutput: 'NO\nNO', isEdgeCase: true }
    ],
    hints: [
      'Gặp ngoặc mở thì đẩy vào `stack<char>`.',
      'Gặp ngoặc đóng: nếu stack rỗng hoặc đỉnh stack không khớp cặp tương ứng thì sai ngay.',
      'Kết thúc duyệt xâu, nhớ kiểm tra `st.empty()`!'
    ],
    editorial: 'Stack chuẩn O(N). Nhớ kiểm tra `st.empty()` trước khi gọi `st.top()` để tránh Undefined Behavior.',
    starterCode: CPP_BASE
  },
  {
    id: 'sq-02',
    code: 'DSA-14',
    fileName: 'arena_14_next_greater.cpp',
    title: 'Phần tử lớn hơn đầu tiên bên phải',
    topic: 'stack-queue',
    difficulty: 'easy',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['Monotonic Stack'],
    statement:
      'Cho mảng `N` số nguyên `a[1..N]`. Với mỗi phần tử `a[i]`, tìm giá trị phần tử đầu tiên ở bên phải nó (`j > i`) mà `a[j] > a[i]`. Nếu không có, in `-1`.',
    inputFormat: 'Dòng 1: `N`.\nDòng 2: `N` số nguyên `a[i]`.',
    outputFormat: '`N` số nguyên cách nhau bởi dấu cách.',
    constraints: ['1 ≤ N ≤ 2×10^5', '-10^9 ≤ a[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '5\n2 1 5 3 4', expectedOutput: '5 5 -1 4 -1' },
      { name: 'Edge: Giảm dần', input: '4\n9 7 5 1', expectedOutput: '-1 -1 -1 -1', isEdgeCase: true },
      { name: 'Edge: Trùng nhau', input: '4\n3 3 3 5', expectedOutput: '5 5 5 -1', isEdgeCase: true }
    ],
    hints: [
      'Duyệt từ phải sang trái (`i = n - 1` về `0`), duy trì 1 stack giảm dần từ đáy lên đỉnh.',
      'Trong khi `!st.empty() && st.top() <= a[i]`, bỏ `st.top()` ra vì nó bị `a[i]` che khuất.',
      'Đáp án cho `i` là `st.empty() ? -1 : st.top()`, sau đó đẩy `a[i]` vào stack.'
    ],
    editorial: 'Monotonic Stack: mỗi phần tử chỉ push và pop tối đa 1 lần → tổng thời gian O(N).',
    starterCode: CPP_BASE
  },
  {
    id: 'sq-03',
    code: 'DSA-15',
    fileName: 'arena_15_sliding_window_max.cpp',
    title: 'Giá trị lớn nhất cửa sổ trượt độ dài K',
    topic: 'stack-queue',
    difficulty: 'medium',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['Deque', 'Sliding Window'],
    statement:
      'Cho mảng `N` số nguyên `a[0..N-1]` và số nguyên `K`. In ra giá trị lớn nhất của mọi đoạn con liên tiếp độ dài `K`.',
    inputFormat: 'Dòng 1: `N` và `K`.\nDòng 2: `N` số nguyên `a[i]`.',
    outputFormat: '`N - K + 1` số nguyên cách nhau bởi dấu cách.',
    constraints: ['1 ≤ K ≤ N ≤ 2×10^5', '-10^9 ≤ a[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '8 3\n1 3 -1 -3 5 3 6 7', expectedOutput: '3 3 5 5 6 7' },
      { name: 'Edge: K = 1', input: '3 1\n4 -2 9', expectedOutput: '4 -2 9', isEdgeCase: true },
      { name: 'Edge: K = N', input: '4 4\n2 8 1 5', expectedOutput: '8', isEdgeCase: true }
    ],
    hints: [
      'Dùng `deque<int>` lưu CHỈ SỐ sao cho `a[dq[0]] >= a[dq[1]] >= ...` (đơn điệu giảm).',
      'Trước khi đẩy `i` vào cuối `dq`, xóa tất cả chỉ số ở cuối có `a[dq.back()] <= a[i]`.',
      'Xóa đầu `dq` nếu `dq.front() <= i - K`. Với `i >= K - 1`, giá trị lớn nhất là `a[dq.front()]`.'
    ],
    editorial: 'Monotonic Deque chuẩn O(N), nhanh hơn nhiều so với dùng `multiset` O(N log K).',
    starterCode: CPP_BASE
  },
  {
    id: 'sq-04',
    code: 'DSA-16',
    fileName: 'arena_16_histogram.cpp',
    title: 'Hình chữ nhật lớn nhất trong biểu đồ cột',
    topic: 'stack-queue',
    difficulty: 'hard',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['Monotonic Stack'],
    statement:
      'Cho biểu đồ gồm `N` cột liền kề có chiều rộng bằng 1 và chiều cao `h[1..N]`. Tìm diện tích hình chữ nhật lớn nhất nằm hoàn toàn bên trong biểu đồ.',
    inputFormat: 'Dòng 1: `N`.\nDòng 2: `N` số nguyên không âm `h[i]`.',
    outputFormat: 'Diện tích lớn nhất.',
    constraints: ['1 ≤ N ≤ 2×10^5', '0 ≤ h[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '6\n2 1 5 6 2 3', expectedOutput: '10' },
      { name: 'Sample #2', input: '2\n2 4', expectedOutput: '4' },
      { name: 'Edge: Cột bằng nhau', input: '5\n4 4 4 4 4', expectedOutput: '20', isEdgeCase: true }
    ],
    hints: [
      'Với mỗi cột `i`, tìm cột đầu tiên bên trái `L[i]` và bên phải `R[i]` thấp hơn `h[i]`.',
      'Khi đó hình chữ nhật lấy `h[i]` làm chiều cao có diện tích `1LL * h[i] * (R[i] - L[i] - 1)`.',
      'Dùng Monotonic Stack tăng dần tìm `L` và `R` trong O(N).'
    ],
    editorial: 'Hoặc dùng 1 stack duy nhất thêm cột chốt chiều cao `0` ở cuối mảng để tự động pop hết các cột còn lại. Tổng thời gian O(N).',
    starterCode: CPP_BASE
  },
  {
    id: 'sq-05',
    code: 'DSA-17',
    fileName: 'arena_17_connect_ropes.cpp',
    title: 'Nối dây chi phí nhỏ nhất (Min-Heap)',
    topic: 'stack-queue',
    difficulty: 'easy',
    targetComplexity: 'O(N log N)',
    timeLimitMs: 1000,
    tags: ['Priority Queue', 'Greedy'],
    statement:
      'Có `N` sợi dây có độ dài `a[1..N]`. Mỗi lần nối 2 sợi độ dài `x` và `y` tốn chi phí `x + y` và tạo ra sợi mới dài `x + y`. Tính tổng chi phí nhỏ nhất để nối tất cả thành 1 sợi dây duy nhất.',
    inputFormat: 'Dòng 1: `N`.\nDòng 2: `N` số nguyên dương `a[i]`.',
    outputFormat: 'Tổng chi phí nhỏ nhất.',
    constraints: ['1 ≤ N ≤ 2×10^5', '1 ≤ a[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '4\n4 3 2 6', expectedOutput: '29' },
      { name: 'Edge: N = 1', input: '1\n10', expectedOutput: '0', isEdgeCase: true },
      { name: 'Edge: 3 sợi bằng nhau', input: '3\n5 5 5', expectedOutput: '25', isEdgeCase: true }
    ],
    hints: [
      'Luôn nối 2 sợi dây NGẮN NHẤT hiện tại (tư tưởng cây Huffman).',
      'Dùng Min-Heap: `priority_queue<long long, vector<long long>, greater<long long>> pq`.',
      'Lặp khi `pq.size() > 1`: lấy 2 phần tử nhỏ nhất `x, y`, cộng `x + y` vào đáp án rồi đẩy `x + y` trở lại `pq`.'
    ],
    editorial: 'Min-Heap cho phép lấy 2 phần tử nhỏ nhất và chèn lại trong O(log N) → tổng O(N log N). Chú ý `N = 1` thì chi phí là `0`.',
    starterCode: CPP_BASE
  },
  {
    id: 'sq-06',
    code: 'DSA-18',
    fileName: 'arena_18_running_median.cpp',
    title: 'Trung vị động sau mỗi lần thêm số (Two Heaps)',
    topic: 'stack-queue',
    difficulty: 'hard',
    targetComplexity: 'O(N log N)',
    timeLimitMs: 1000,
    tags: ['Priority Queue', 'Two Heaps'],
    statement:
      'Lần lượt thêm `N` số nguyên vào một tập hợp ban đầu rỗng. Sau mỗi lần thêm số thứ `i`, hãy in ra phần tử trung vị hiện tại (nếu có số chẵn phần tử, lấy phần tử ở vị trí `i / 2`, tức trung vị nhỏ hơn trong 2 số giữa).',
    inputFormat: 'Dòng 1: `N`.\nDòng 2: `N` số nguyên `a[1..N]`.',
    outputFormat: '`N` số nguyên là trung vị sau từng bước, cách nhau bởi dấu cách.',
    constraints: ['1 ≤ N ≤ 2×10^5', '-10^9 ≤ a[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '6\n5 15 1 3 8 7', expectedOutput: '5 5 5 3 5 5' },
      { name: 'Edge: Tăng dần', input: '5\n1 2 3 4 5', expectedOutput: '1 1 2 2 3', isEdgeCase: true }
    ],
    hints: [
      'Duy trì 2 heap: `left` (Max-Heap chứa nửa nhỏ hơn) và `right` (Min-Heap chứa nửa lớn hơn).',
      'Luôn giữ cân bằng `left.size() == right.size()` hoặc `left.size() == right.size() + 1`.',
      'Khi đó trung vị yêu cầu luôn nằm ngay tại `left.top()`!'
    ],
    editorial: 'Kỹ thuật Two Heaps kinh điển: mỗi bước thêm và cân bằng mất O(log N), đọc trung vị O(1).',
    starterCode: CPP_BASE
  },

  // ===================== 4. QUAY LUI & SỐ HỌC (5) =====================
  {
    id: 'rm-01',
    code: 'DSA-19',
    fileName: 'arena_19_modpow.cpp',
    title: 'Lũy thừa nhanh a^b mod (10^9 + 7)',
    topic: 'recursion-math',
    difficulty: 'easy',
    targetComplexity: 'O(log b)',
    timeLimitMs: 1000,
    tags: ['Math', 'Binary Exponentiation'],
    statement:
      'Cho `T` truy vấn, mỗi truy vấn gồm hai số nguyên không âm `a, b`. Tính `a^b mod (10^9 + 7)` (quy ước `0^0 = 1`).',
    inputFormat: 'Dòng 1: `T`.\n`T` dòng tiếp theo: mỗi dòng hai số `a b`.',
    outputFormat: '`T` dòng kết quả.',
    constraints: ['1 ≤ T ≤ 10^5', '0 ≤ a, b ≤ 10^18'],
    tests: [
      { name: 'Sample #1', input: '4\n2 10\n3 0\n0 0\n2 1000000000', expectedOutput: '1024\n1\n1\n140625001' },
      { name: 'Edge: a lớn hơn MOD', input: '2\n1000000009 2\n0 5', expectedOutput: '4\n0', isEdgeCase: true }
    ],
    hints: [
      'Áp dụng chia để trị nhị phân: nếu `b` lẻ nhân `res = res * a % MOD`, rồi bình phương `a = a * a % MOD`, `b >>= 1`.',
      'Nhớ lấy `a %= MOD` ngay từ đầu trước khi nhân kẻo `a * a` tràn `long long`!'
    ],
    editorial: 'Lũy thừa nhị phân O(log b) ≤ 60 phép nhân cho mỗi truy vấn.',
    starterCode: CPP_BASE
  },
  {
    id: 'rm-02',
    code: 'DSA-20',
    fileName: 'arena_20_sieve_range.cpp',
    title: 'Đếm số nguyên tố trong đoạn [L, R]',
    topic: 'recursion-math',
    difficulty: 'easy',
    targetComplexity: 'O(MAX log log MAX + Q)',
    timeLimitMs: 1000,
    tags: ['Sieve', 'Prefix Sum', 'Math'],
    statement:
      'Cho `Q` truy vấn, mỗi truy vấn gồm hai số `L, R` (`1 ≤ L ≤ R ≤ 10^6`). Đếm xem có bao nhiêu số nguyên tố trong đoạn `[L, R]`.',
    inputFormat: 'Dòng 1: `Q`.\n`Q` dòng tiếp theo: mỗi dòng `L R`.',
    outputFormat: '`Q` dòng, mỗi dòng là số lượng số nguyên tố.',
    constraints: ['1 ≤ Q ≤ 10^5', '1 ≤ L ≤ R ≤ 10^6'],
    tests: [
      { name: 'Sample #1', input: '3\n1 10\n10 20\n1 1', expectedOutput: '4\n4\n0' },
      { name: 'Edge: Hai đầu nguyên tố', input: '2\n2 2\n2 100', expectedOutput: '1\n25', isEdgeCase: true }
    ],
    hints: [
      'Dùng Sàng Eratosthenes đánh dấu toàn bộ số nguyên tố đến `10^6`.',
      'Xây mảng cộng dồn `pref[i]` = số lượng số nguyên tố `<= i`.',
      'Mỗi truy vấn trả lời O(1): `pref[R] - pref[L - 1]`.'
    ],
    editorial: 'Kết hợp Sàng nguyên tố + Prefix Sum giúp trả lời `10^5` truy vấn tức thì trong vài mili-giây.',
    starterCode: CPP_BASE
  },
  {
    id: 'rm-03',
    code: 'DSA-21',
    fileName: 'arena_21_subset_sum_count.cpp',
    title: 'Đếm số tập con có tổng bằng S (Quay lui / Meet-in-the-Middle)',
    topic: 'recursion-math',
    difficulty: 'medium',
    targetComplexity: 'O(2^N)',
    timeLimitMs: 1000,
    tags: ['Backtracking', 'Bitmask'],
    statement:
      'Cho `N` số nguyên dương `a[1..N]` và mục tiêu `S`. Đếm số lượng tập con các chỉ số sao cho tổng các phần tử trong tập con đúng bằng `S`.',
    inputFormat: 'Dòng 1: `N` và `S`.\nDòng 2: `N` số nguyên dương `a[i]`.',
    outputFormat: 'Số tập con thỏa mãn.',
    constraints: ['1 ≤ N ≤ 20', '1 ≤ a[i] ≤ 10^9', '0 ≤ S ≤ 10^12'],
    tests: [
      { name: 'Sample #1', input: '4 5\n1 2 3 2', expectedOutput: '3' },
      { name: 'Edge: S = 0 (tập rỗng)', input: '3 0\n1 2 3', expectedOutput: '1', isEdgeCase: true },
      { name: 'Edge: Không có cách', input: '3 10\n1 2 3', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Với `N ≤ 20`, tổng số tập con chỉ là `2^20 ≈ 10^6` — quay lui kèm cắt nhánh (`if (cur > S) return;`) chạy cực nhanh.',
      'Tại bước `idx`, có 2 nhánh: không chọn `a[idx]` hoặc chọn `a[idx]`.',
      'Với `S = 0`, tập rỗng được tính là 1 cách.'
    ],
    editorial: 'Quay lui cắt nhánh `cur > S` chạy dưới 10ms với `N = 20`. Nếu `N = 40`, nâng lên Meet-in-the-Middle `O(2^(N/2) log)`.',
    starterCode: CPP_BASE
  },
  {
    id: 'rm-04',
    code: 'DSA-22',
    fileName: 'arena_22_n_queens.cpp',
    title: 'Đếm số cách xếp N quân hậu (N-Queens)',
    topic: 'recursion-math',
    difficulty: 'medium',
    targetComplexity: 'O(N!)',
    timeLimitMs: 1500,
    tags: ['Backtracking'],
    statement:
      'Trên bàn cờ vua kích thước `N × N`, đếm số cách đặt `N` quân hậu sao cho không có hai quân hậu nào ăn nhau (cùng hàng, cùng cột, hoặc cùng đường chéo).',
    inputFormat: 'Một số nguyên `N`.',
    outputFormat: 'Số cách xếp hợp lệ.',
    constraints: ['1 ≤ N ≤ 12'],
    tests: [
      { name: 'Sample #1 (N=4)', input: '4', expectedOutput: '2' },
      { name: 'Sample #2 (N=8)', input: '8', expectedOutput: '92' },
      { name: 'Edge: N = 1', input: '1', expectedOutput: '1', isEdgeCase: true },
      { name: 'Edge: N = 2, 3', input: '3', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Đặt mỗi hàng đúng 1 quân hậu (`row = 0..N-1`).',
      'Dùng 3 mảng đánh dấu `col[c]`, đường chéo chính `d1[r - c + N]`, đường chéo phụ `d2[r + c]` để kiểm tra trong O(1).',
      'Thử đặt cột `c`, gọi đệ quy `row + 1`, rồi hoàn trả trạng thái (backtrack).'
    ],
    editorial: 'Đánh dấu 3 mảng O(1) thay vì quét lại bàn cờ giúp `N = 12` chạy trong vài chục mili-giây.',
    starterCode: CPP_BASE
  },
  {
    id: 'rm-05',
    code: 'DSA-23',
    fileName: 'arena_23_ncr_mod.cpp',
    title: 'Tính tổ hợp C(n, k) mod (10^9 + 7)',
    topic: 'recursion-math',
    difficulty: 'medium',
    targetComplexity: 'O(MAXN + Q)',
    timeLimitMs: 1000,
    tags: ['Combinatorics', 'Math', 'ModPow'],
    statement:
      'Cho `Q` truy vấn, mỗi truy vấn gồm hai số nguyên `n, k`. Tính tổ hợp `C(n, k) mod (10^9 + 7)` (nếu `k > n` hoặc `k < 0`, kết quả là `0`).',
    inputFormat: 'Dòng 1: `Q`.\n`Q` dòng tiếp theo: mỗi dòng `n k`.',
    outputFormat: '`Q` dòng kết quả.',
    constraints: ['1 ≤ Q ≤ 10^5', '0 ≤ n, k ≤ 10^6'],
    tests: [
      { name: 'Sample #1', input: '4\n5 2\n10 0\n10 10\n3 5', expectedOutput: '10\n1\n1\n0' },
      { name: 'Edge: n lớn', input: '2\n100000 50000\n0 0', expectedOutput: '149033233\n1', isEdgeCase: true }
    ],
    hints: [
      'Tiền xử lý mảng giai thừa `fact[i] = i! % MOD` đến `10^6`.',
      'Tính nghịch đảo modulo `invFact[MAXN] = modpow(fact[MAXN], MOD - 2)` theo định lý Fermat nhỏ.',
      'Tính ngược `invFact[i - 1] = invFact[i] * i % MOD` trong O(MAXN), rồi mỗi truy vấn chỉ tốn O(1)!'
    ],
    editorial: 'Dùng nghịch đảo giai thừa tính ngược chỉ tốn 1 lần `modpow` duy nhất thay vì `Q` lần.',
    starterCode: CPP_BASE
  },

  // ===================== 5. QUY HOẠCH ĐỘNG (7) =====================
  {
    id: 'dp-01',
    code: 'DSA-24',
    fileName: 'arena_24_climb_stairs.cpp',
    title: 'Đếm số cách leo cầu thang (1, 2 hoặc 3 bước)',
    topic: 'dp',
    difficulty: 'easy',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['DP 1D'],
    statement:
      'Một cầu thang có `N` bậc. Mỗi bước bạn có thể nhảy lên `1`, `2` hoặc `3` bậc. Đếm số cách leo từ bậc `0` lên đúng bậc `N` (lấy dư cho `10^9 + 7`).',
    inputFormat: 'Một số nguyên `N`.',
    outputFormat: 'Số cách leo mod `10^9 + 7`.',
    constraints: ['0 ≤ N ≤ 10^6'],
    tests: [
      { name: 'Sample #1', input: '4', expectedOutput: '7' },
      { name: 'Sample #2', input: '10', expectedOutput: '274' },
      { name: 'Edge: N = 0', input: '0', expectedOutput: '1', isEdgeCase: true }
    ],
    hints: [
      'Gọi `dp[i]` là số cách lên bậc `i`, với `dp[0] = 1`.',
      'Công thức chuyển: `dp[i] = (dp[i-1] + dp[i-2] + dp[i-3]) % MOD`.',
      'Có thể tối ưu bộ nhớ O(1) chỉ giữ 3 biến gần nhất.'
    ],
    editorial: 'Bài DP 1 chiều nền tảng. Khởi tạo `dp[0] = 1`, `dp[1] = 1`, `dp[2] = 2`.',
    starterCode: CPP_BASE
  },
  {
    id: 'dp-02',
    code: 'DSA-25',
    fileName: 'arena_25_coin_change.cpp',
    title: 'Đổi tiền ít tờ nhất (Coin Change)',
    topic: 'dp',
    difficulty: 'easy',
    targetComplexity: 'O(N × S)',
    timeLimitMs: 1000,
    tags: ['DP 1D', 'Unbounded Knapsack'],
    statement:
      'Cho `N` mệnh giá xu `c[1..N]` (mỗi mệnh giá có số lượng vô hạn) và số tiền cần đổi `S`. Tìm số đồng xu ít nhất để tạo ra đúng tổng `S`. Nếu không thể đổi được, in `-1`.',
    inputFormat: 'Dòng 1: `N` và `S`.\nDòng 2: `N` mệnh giá `c[i]`.',
    outputFormat: 'Số đồng xu ít nhất, hoặc `-1`.',
    constraints: ['1 ≤ N ≤ 100', '0 ≤ S ≤ 10^5', '1 ≤ c[i] ≤ 10^5'],
    tests: [
      { name: 'Sample #1', input: '3 11\n1 5 7', expectedOutput: '3' },
      { name: 'Sample #2 (Không đổi được)', input: '2 3\n2 4', expectedOutput: '-1' },
      { name: 'Edge: S = 0', input: '3 0\n2 5 10', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Gọi `dp[x]` là số xu ít nhất để tạo tổng `x`, khởi tạo `dp[0] = 0` và các giá trị khác bằng `INF = 1e9`.',
      'Duyệt `x` từ `1` đến `S`, với mỗi đồng xu `c`: nếu `x >= c` thì `dp[x] = min(dp[x], dp[x - c] + 1)`.',
      'Nếu `dp[S] >= INF` thì in `-1`.'
    ],
    editorial: 'Tham lam chọn mệnh giá lớn nhất sẽ SAI ở test `{1, 5, 7}, S = 11` (tham lam ra 7+1+1+1+1 = 5 tờ, trong khi DP ra 5+5+1 = 3 tờ!).',
    starterCode: CPP_BASE
  },
  {
    id: 'dp-03',
    code: 'DSA-26',
    fileName: 'arena_26_knapsack01.cpp',
    title: 'Bài toán Cái túi 0/1 (0/1 Knapsack)',
    topic: 'dp',
    difficulty: 'medium',
    targetComplexity: 'O(N × W)',
    timeLimitMs: 1000,
    tags: ['DP', 'Knapsack'],
    statement:
      'Có `N` món đồ, món thứ `i` nặng `w[i]` và có giá trị `v[i]`. Cái túi chịu được tối đa trọng lượng `W`. Mỗi món chỉ được chọn tối đa 1 lần. Tìm tổng giá trị lớn nhất mang được.',
    inputFormat: 'Dòng 1: `N` và `W`.\n`N` dòng tiếp theo: mỗi dòng `w[i] v[i]`.',
    outputFormat: 'Tổng giá trị lớn nhất.',
    constraints: ['1 ≤ N ≤ 100', '1 ≤ W ≤ 10^5', '1 ≤ w[i] ≤ W', '1 ≤ v[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '3 8\n3 30\n4 50\n5 60', expectedOutput: '90' },
      { name: 'Sample #2', input: '4 5\n2 3\n3 4\n4 5\n5 6', expectedOutput: '7' },
      { name: 'Edge: Giá trị 64-bit', input: '2 10\n5 1000000000\n5 1000000000', expectedOutput: '2000000000', isEdgeCase: true }
    ],
    hints: [
      'Dùng mảng 1 chiều `vector<long long> dp(W + 1, 0)` để tiết kiệm bộ nhớ.',
      'Với từng món `(w, v)`, duyệt ngược `j` từ `W` về `w`: `dp[j] = max(dp[j], dp[j - w] + v)`.',
      'Tại sao phải duyệt NGƯỢC? Để mỗi món chỉ được chọn tối đa 1 lần (duyệt xuôi sẽ biến thành chọn vô hạn lần!).'
    ],
    editorial: 'Balo 0/1 tối ưu 1 chiều: thời gian O(NW), bộ nhớ O(W). Nhớ dùng `long long` vì `v[i]` lên tới `10^9`.',
    starterCode: CPP_BASE
  },
  {
    id: 'dp-04',
    code: 'DSA-27',
    fileName: 'arena_27_lis.cpp',
    title: 'Dãy con tăng nghiêm ngặt dài nhất (LIS)',
    topic: 'dp',
    difficulty: 'medium',
    targetComplexity: 'O(N log N)',
    timeLimitMs: 1000,
    tags: ['DP', 'Binary Search'],
    statement:
      'Cho mảng `N` số nguyên `a[1..N]`. Tìm độ dài dãy con (không nhất thiết liên tiếp) tăng NGHIÊM NGẶT dài nhất (`a[i_1] < a[i_2] < ... < a[i_k]`).',
    inputFormat: 'Dòng 1: `N`.\nDòng 2: `N` số nguyên `a[i]`.',
    outputFormat: 'Độ dài LIS.',
    constraints: ['1 ≤ N ≤ 2×10^5', '-10^9 ≤ a[i] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '8\n7 3 5 3 6 2 9 8', expectedOutput: '4' },
      { name: 'Edge: Giảm dần', input: '5\n5 4 3 2 1', expectedOutput: '1', isEdgeCase: true },
      { name: 'Edge: Bằng nhau', input: '4\n7 7 7 7', expectedOutput: '1', isEdgeCase: true }
    ],
    hints: [
      'DP O(N^2) sẽ bị TLE với `N = 2×10^5`.',
      'Duy trì mảng `tails`, trong đó `tails[len]` là giá trị kết thúc nhỏ nhất có thể của 1 dãy tăng độ dài `len + 1`.',
      'Với mỗi `x`, tìm `it = lower_bound(tails.begin(), tails.end(), x)`. Nếu `it == tails.end()` thì `push_back(x)`, ngược lại `*it = x`.'
    ],
    editorial: 'Patience Sorting + `lower_bound`: O(N log N). Nếu đề đổi thành "không giảm" (`<=`), chỉ cần thay `lower_bound` bằng `upper_bound`.',
    starterCode: CPP_BASE
  },
  {
    id: 'dp-05',
    code: 'DSA-28',
    fileName: 'arena_28_lcs.cpp',
    title: 'Dãy con chung dài nhất (LCS)',
    topic: 'dp',
    difficulty: 'medium',
    targetComplexity: 'O(|S| × |T|)',
    timeLimitMs: 1000,
    tags: ['DP 2D', 'String'],
    statement:
      'Cho hai xâu ký tự `S` và `T`. Tìm độ dài dãy con chung dài nhất (các ký tự giữ nguyên thứ tự tương đối, không cần liên tiếp).',
    inputFormat: 'Dòng 1: xâu `S`.\nDòng 2: xâu `T`.',
    outputFormat: 'Độ dài LCS.',
    constraints: ['1 ≤ |S|, |T| ≤ 2000'],
    tests: [
      { name: 'Sample #1', input: 'abcde\nace', expectedOutput: '3' },
      { name: 'Sample #2', input: 'axyb\nabyxb', expectedOutput: '3' },
      { name: 'Edge: Không có ký tự chung', input: 'abc\ndef', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Gọi `dp[i][j]` là độ dài LCS của tiền tố `S[0..i-1]` và `T[0..j-1]`.',
      'Nếu `S[i-1] == T[j-1]` thì `dp[i][j] = dp[i-1][j-1] + 1`.',
      'Ngược lại `dp[i][j] = max(dp[i-1][j], dp[i][j-1])`.'
    ],
    editorial: 'DP 2 chiều kinh điển O(NM). Có thể nén còn 2 hàng để giảm bộ nhớ xuống O(M).',
    starterCode: CPP_BASE
  },
  {
    id: 'dp-06',
    code: 'DSA-29',
    fileName: 'arena_29_edit_distance.cpp',
    title: 'Khoảng cách chỉnh sửa hai xâu (Edit Distance)',
    topic: 'dp',
    difficulty: 'medium',
    targetComplexity: 'O(|S| × |T|)',
    timeLimitMs: 1000,
    tags: ['DP 2D', 'String'],
    statement:
      'Cho hai xâu `S` và `T`. Mỗi thao tác bạn có thể: thêm 1 ký tự, xóa 1 ký tự, hoặc thay thế 1 ký tự. Tìm số thao tác ít nhất để biến `S` thành `T`.',
    inputFormat: 'Dòng 1: xâu `S`.\nDòng 2: xâu `T`.',
    outputFormat: 'Số thao tác tối thiểu.',
    constraints: ['1 ≤ |S|, |T| ≤ 1500'],
    tests: [
      { name: 'Sample #1', input: 'LOVE\nMOVIE', expectedOutput: '2' },
      { name: 'Sample #2', input: 'horse\nros', expectedOutput: '3' },
      { name: 'Edge: Hai xâu giống hệt', input: 'algorithm\nalgorithm', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Gọi `dp[i][j]` là số phép biến đổi `S[0..i-1]` thành `T[0..j-1]`.',
      'Khởi tạo biên: `dp[i][0] = i` (xóa hết) và `dp[0][j] = j` (thêm hết).',
      'Nếu `S[i-1] == T[j-1]` thì `dp[i][j] = dp[i-1][j-1]`, ngược lại `1 + min({dp[i-1][j], dp[i][j-1], dp[i-1][j-1]})`.'
    ],
    editorial: 'Khoảng cách Levenshtein: O(|S|×|T|), rất hay xuất hiện trong phỏng vấn lẫn đề học sinh giỏi.',
    starterCode: CPP_BASE
  },
  {
    id: 'dp-07',
    code: 'DSA-30',
    fileName: 'arena_30_grid_max_path.cpp',
    title: 'Đường đi tổng lớn nhất trên lưới N × M',
    topic: 'dp',
    difficulty: 'easy',
    targetComplexity: 'O(N × M)',
    timeLimitMs: 1000,
    tags: ['DP 2D', 'Grid'],
    statement:
      'Cho bảng số kích thước `N × M` (có thể chứa số âm). Xuất phát từ ô `(1, 1)` đến ô `(N, M)`, mỗi bước chỉ được đi sang phải `(r, c+1)` hoặc xuống dưới `(r+1, c)`. Tìm tổng điểm lớn nhất.',
    inputFormat: 'Dòng 1: `N` và `M`.\n`N` dòng tiếp theo, mỗi dòng `M` số nguyên.',
    outputFormat: 'Tổng điểm lớn nhất.',
    constraints: ['1 ≤ N, M ≤ 1000', '-10^9 ≤ a[r][c] ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '3 3\n1 3 1\n1 5 1\n4 2 1', expectedOutput: '12' },
      { name: 'Edge: Lưới số âm', input: '2 2\n-5 -2\n-3 -1', expectedOutput: '-8', isEdgeCase: true }
    ],
    hints: [
      'Khởi tạo `dp` bằng `-1e18` (đừng dùng `0` vì ô có thể âm!), đặt `dp[1][1] = a[1][1]`.',
      'Với mỗi ô `(r, c)`, chọn `max(dp[r-1][c], dp[r][c-1]) + a[r][c]`.'
    ],
    editorial: 'Grid DP cơ bản O(NM). Thử gắn `#include "viz.h"` và `viz_matrix(dp, r, c)` để xem lưới DP điền từng ô!',
    starterCode: CPP_BASE
  },

  // ===================== 6. ĐỒ THỊ (6) =====================
  {
    id: 'gr-01',
    code: 'DSA-31',
    fileName: 'arena_31_connected_components.cpp',
    title: 'Đếm số thành phần liên thông',
    topic: 'graph',
    difficulty: 'easy',
    targetComplexity: 'O(V + E)',
    timeLimitMs: 1000,
    tags: ['Graph', 'DFS', 'BFS'],
    statement:
      'Cho đồ thị vô hướng gồm `N` đỉnh (đánh số `1..N`) và `M` cạnh. Hãy đếm số thành phần liên thông của đồ thị.',
    inputFormat: 'Dòng 1: `N` và `M`.\n`M` dòng tiếp theo: mỗi dòng `u v`.',
    outputFormat: 'Số thành phần liên thông.',
    constraints: ['1 ≤ N ≤ 10^5', '0 ≤ M ≤ 2×10^5'],
    tests: [
      { name: 'Sample #1', input: '5 3\n1 2\n2 3\n4 5', expectedOutput: '2' },
      { name: 'Edge: Không có cạnh', input: '4 0', expectedOutput: '4', isEdgeCase: true },
      { name: 'Edge: Đầy đủ liên thông', input: '4 3\n1 2\n2 3\n3 4', expectedOutput: '1', isEdgeCase: true }
    ],
    hints: [
      'Lưu đồ thị bằng danh sách kề `vector<vector<int>> adj(n + 1)`.',
      'Duyệt `i = 1..N`: nếu chưa thăm `i`, tăng biến đếm rồi chạy BFS/DFS đánh dấu toàn bộ đỉnh cùng thành phần.'
    ],
    editorial: 'BFS hoặc DFS không đệ quy (tránh tràn stack khi đồ thị là đường thẳng 10^5 đỉnh) chạy O(V + E).',
    starterCode: CPP_BASE
  },
  {
    id: 'gr-02',
    code: 'DSA-32',
    fileName: 'arena_32_bfs_shortest.cpp',
    title: 'Đường đi ngắn nhất không trọng số (BFS)',
    topic: 'graph',
    difficulty: 'easy',
    targetComplexity: 'O(V + E)',
    timeLimitMs: 1000,
    tags: ['Graph', 'BFS'],
    statement:
      'Cho đồ thị vô hướng `N` đỉnh, `M` cạnh và hai đỉnh `S, T`. Tìm số cạnh ít nhất trên đường đi từ `S` đến `T`. Nếu không có đường đi, in `-1`.',
    inputFormat: 'Dòng 1: `N M S T`.\n`M` dòng tiếp theo: mỗi dòng `u v`.',
    outputFormat: 'Khoảng cách ngắn nhất, hoặc `-1`.',
    constraints: ['1 ≤ N ≤ 10^5', '0 ≤ M ≤ 2×10^5', '1 ≤ S, T ≤ N'],
    tests: [
      { name: 'Sample #1', input: '5 5 1 5\n1 2\n1 3\n2 4\n3 4\n4 5', expectedOutput: '3' },
      { name: 'Edge: S == T', input: '3 1 2 2\n1 3', expectedOutput: '0', isEdgeCase: true },
      { name: 'Edge: Không liên thông', input: '4 2 1 4\n1 2\n3 4', expectedOutput: '-1', isEdgeCase: true }
    ],
    hints: [
      'Khởi tạo `vector<int> dist(n + 1, -1)`, `dist[S] = 0`, đẩy `S` vào `queue<int>`.',
      'Mỗi khi lấy `u` từ queue, duyệt các đỉnh kề `v`: nếu `dist[v] == -1`, gán `dist[v] = dist[u] + 1` và đẩy `v` vào queue.'
    ],
    editorial: 'BFS loang theo từng lớp khoảng cách đảm bảo lần đầu chạm `v` luôn là đường đi ngắn nhất. Thử gắn `viz_graph(adj, dist, u)` để xem BFS loang trực tiếp!',
    starterCode: CPP_BASE
  },
  {
    id: 'gr-03',
    code: 'DSA-33',
    fileName: 'arena_33_maze_bfs.cpp',
    title: 'Thoát khỏi mê cung lưới (Grid BFS)',
    topic: 'graph',
    difficulty: 'medium',
    targetComplexity: 'O(N × M)',
    timeLimitMs: 1000,
    tags: ['Grid BFS', 'Graph'],
    statement:
      'Cho bản đồ mê cung kích thước `N × M` gồm `.` (đường đi), `#` (tường), `S` (xuất phát) và `E` (đích). Mỗi bước đi sang 4 ô kề cạnh. Tìm số bước ít nhất từ `S` đến `E`, hoặc in `-1` nếu không thể.',
    inputFormat: 'Dòng 1: `N M`.\n`N` dòng tiếp theo: mỗi dòng một xâu dài `M`.',
    outputFormat: 'Số bước tối thiểu, hoặc `-1`.',
    constraints: ['1 ≤ N, M ≤ 1000'],
    tests: [
      { name: 'Sample #1', input: '4 5\nS.#..\n..#..\n#...#\n..#.E', expectedOutput: '7' },
      { name: 'Sample #2 (Bị chặn)', input: '3 3\nS#.\n##.\n..E', expectedOutput: '-1' }
    ],
    hints: [
      'Dùng 2 mảng hướng `dr[4] = {-1, 1, 0, 0}`, `dc[4] = {0, 0, -1, 1}`.',
      'Chạy BFS từ tọa độ `(sr, sc)` với mảng `dist[N][M]` khởi tạo `-1`, bỏ qua ô ngoài biên hoặc ký tự `#`.'
    ],
    editorial: 'Grid BFS O(NM). Chú ý kiểm tra biên `0 <= nr && nr < N && 0 <= nc && nc < M` trước khi truy cập mảng.',
    starterCode: CPP_BASE
  },
  {
    id: 'gr-04',
    code: 'DSA-34',
    fileName: 'arena_34_bipartite.cpp',
    title: 'Kiểm tra đồ thị hai phía (Bipartite Graph)',
    topic: 'graph',
    difficulty: 'medium',
    targetComplexity: 'O(V + E)',
    timeLimitMs: 1000,
    tags: ['Graph', 'BFS', '2-Coloring'],
    statement:
      'Cho đồ thị vô hướng `N` đỉnh, `M` cạnh (có thể không liên thông). Kiểm tra xem có thể tô mỗi đỉnh bằng 1 trong 2 màu sao cho mọi cạnh đều nối hai đỉnh khác màu hay không. In `YES` hoặc `NO`.',
    inputFormat: 'Dòng 1: `N M`.\n`M` dòng tiếp theo: mỗi dòng `u v`.',
    outputFormat: '`YES` hoặc `NO`.',
    constraints: ['1 ≤ N ≤ 10^5', '0 ≤ M ≤ 2×10^5'],
    tests: [
      { name: 'Sample #1 (Hai phía)', input: '4 4\n1 2\n2 3\n3 4\n4 1', expectedOutput: 'YES' },
      { name: 'Sample #2 (Chu trình lẻ)', input: '3 3\n1 2\n2 3\n3 1', expectedOutput: 'NO' },
      { name: 'Edge: Nhiều thành phần', input: '5 3\n1 2\n3 4\n4 5', expectedOutput: 'YES', isEdgeCase: true }
    ],
    hints: [
      'Dùng mảng `color(n + 1, -1)`. Duyệt mọi đỉnh `i` (vì đồ thị có thể nhiều thành phần liên thông!).',
      'Khi BFS từ `u`, mọi đỉnh kề `v`: nếu chưa tô màu thì tô `1 - color[u]`; nếu đã tô mà `color[v] == color[u]` thì kết luận `NO` ngay.'
    ],
    editorial: 'Đồ thị là hai phía khi và chỉ khi không chứa chu trình độ dài lẻ. Kiểm tra bằng 2-coloring BFS tốn O(V + E).',
    starterCode: CPP_BASE
  },
  {
    id: 'gr-05',
    code: 'DSA-35',
    fileName: 'arena_35_topo_sort.cpp',
    title: 'Sắp xếp Topo thứ tự từ điển nhỏ nhất',
    topic: 'graph',
    difficulty: 'medium',
    targetComplexity: 'O((V + E) log V)',
    timeLimitMs: 1000,
    tags: ['Graph', 'Topological Sort', 'Priority Queue'],
    statement:
      'Cho đồ thị có hướng `N` đỉnh và `M` cung `(u → v)`. Tìm một thứ tự Topo có thứ tự từ điển NHỎ NHẤT. Nếu đồ thị có chu trình (không tồn tại thứ tự Topo), in `-1`.',
    inputFormat: 'Dòng 1: `N M`.\n`M` dòng tiếp theo: mỗi dòng `u v`.',
    outputFormat: '`N` đỉnh cách nhau bởi dấu cách, hoặc `-1`.',
    constraints: ['1 ≤ N ≤ 10^5', '0 ≤ M ≤ 2×10^5'],
    tests: [
      { name: 'Sample #1', input: '4 3\n1 3\n2 3\n3 4', expectedOutput: '1 2 3 4' },
      { name: 'Sample #2 (Có chu trình)', input: '3 3\n1 2\n2 3\n3 1', expectedOutput: '-1' },
      { name: 'Edge: Thứ tự từ điển', input: '4 2\n4 2\n3 1', expectedOutput: '3 1 4 2', isEdgeCase: true }
    ],
    hints: [
      'Thuật toán Kahn: tính bán bậc vào `indeg[v]` của mọi đỉnh.',
      'Để có thứ tự từ điển nhỏ nhất, thay `queue<int>` bằng Min-Heap `priority_queue<int, vector<int>, greater<int>>`.',
      'Nếu sau khi chạy xong `order.size() < N` thì đồ thị có chu trình → in `-1`.'
    ],
    editorial: 'Kahn + Min-Heap luôn chọn đỉnh sẵn sàng có chỉ số nhỏ nhất ở mỗi bước → O((V + E) log V).',
    starterCode: CPP_BASE
  },
  {
    id: 'gr-06',
    code: 'DSA-36',
    fileName: 'arena_36_dijkstra.cpp',
    title: 'Đường đi ngắn nhất có trọng số dương (Dijkstra)',
    topic: 'graph',
    difficulty: 'hard',
    targetComplexity: 'O((V + E) log V)',
    timeLimitMs: 1500,
    tags: ['Graph', 'Dijkstra', 'Priority Queue'],
    statement:
      'Cho đồ thị có hướng `N` đỉnh, `M` cạnh, cạnh `(u → v)` có trọng số dương `w`. Tính khoảng cách ngắn nhất từ đỉnh `1` đến mọi đỉnh `1..N` (in `-1` nếu không tới được).',
    inputFormat: 'Dòng 1: `N M`.\n`M` dòng tiếp theo: mỗi dòng `u v w`.',
    outputFormat: '`N` số nguyên là khoảng cách ngắn nhất từ đỉnh `1` đến `1..N`.',
    constraints: ['1 ≤ N ≤ 10^5', '0 ≤ M ≤ 2×10^5', '1 ≤ w ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '4 5\n1 2 4\n1 3 1\n3 2 2\n2 4 1\n3 4 5', expectedOutput: '0 3 1 4' },
      { name: 'Edge: Đỉnh cô lập', input: '3 1\n1 2 10', expectedOutput: '0 10 -1', isEdgeCase: true }
    ],
    hints: [
      'Khởi tạo `dist(n + 1, 1e18)`, `dist[1] = 0` và dùng Min-Heap lưu `{d, u}` (`pair<long long, int>`).',
      'Khi pop `{d, u}`, BẮT BUỘC kiểm tra `if (d != dist[u]) continue;` để bỏ qua bản ghi cũ, tránh bị TLE!',
      'Dùng `long long` vì tổng trọng số có thể lên tới `10^14`.'
    ],
    editorial: 'Dijkstra chuẩn với Min-Heap O((V + E) log V). Lưu ý có thể gõ snippet `dijkstra` để tham khảo nhanh khung chuẩn.',
    starterCode: CPP_BASE
  },

  // ===================== 7. CÂY, DSU & FENWICK (4) =====================
  {
    id: 'td-01',
    code: 'DSA-37',
    fileName: 'arena_37_dsu_network.cpp',
    title: 'Kết nối mạng động bằng DSU (Union-Find)',
    topic: 'tree-ds',
    difficulty: 'easy',
    targetComplexity: 'O((N + Q) α(N))',
    timeLimitMs: 1000,
    tags: ['DSU', 'Union-Find'],
    statement:
      'Có `N` máy tính ban đầu rời rạc. Thực hiện `Q` thao tác:\n- `1 u v`: nối dây mạng giữa máy `u` và `v`.\n- `2 u v`: kiểm tra `u` và `v` đã thông mạng chưa (in `YES` hoặc `NO`).',
    inputFormat: 'Dòng 1: `N Q`.\n`Q` dòng tiếp theo: `type u v`.',
    outputFormat: 'Với mỗi truy vấn loại 2, in `YES` hoặc `NO`.',
    constraints: ['1 ≤ N, Q ≤ 2×10^5'],
    tests: [
      { name: 'Sample #1', input: '5 6\n1 1 2\n1 2 3\n2 1 3\n2 1 4\n1 3 4\n2 1 4', expectedOutput: 'YES\nNO\nYES' },
      { name: 'Edge: Tự hỏi chính mình', input: '3 2\n2 2 2\n2 1 3', expectedOutput: 'YES\nNO', isEdgeCase: true }
    ],
    hints: [
      'Cài cấu trúc `DSU` với nén đường đi (`p[x] = find(p[x])`) và gộp theo kích thước (`sz[a] < sz[b]`).',
      'Truy vấn 1: `dsu.unite(u, v)`. Truy vấn 2: so sánh `dsu.find(u) == dsu.find(v)`.'
    ],
    editorial: 'DSU có path compression + union by size đạt O(α(N)) ≈ O(1) mỗi thao tác.',
    starterCode: CPP_BASE
  },
  {
    id: 'td-02',
    code: 'DSA-38',
    fileName: 'arena_38_kruskal_mst.cpp',
    title: 'Cây khung nhỏ nhất (Kruskal MST)',
    topic: 'tree-ds',
    difficulty: 'medium',
    targetComplexity: 'O(E log E)',
    timeLimitMs: 1000,
    tags: ['MST', 'Kruskal', 'DSU'],
    statement:
      'Cho đồ thị vô hướng có trọng số gồm `N` đỉnh và `M` cạnh. Tìm tổng trọng số nhỏ nhất để nối tất cả `N` đỉnh thành 1 đồ thị liên thông. Nếu không thể liên thông, in `-1`.',
    inputFormat: 'Dòng 1: `N M`.\n`M` dòng tiếp theo: `u v w`.',
    outputFormat: 'Tổng trọng số cây khung nhỏ nhất, hoặc `-1`.',
    constraints: ['1 ≤ N ≤ 10^5', '0 ≤ M ≤ 2×10^5', '1 ≤ w ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '4 5\n1 2 3\n1 3 5\n2 3 1\n2 4 4\n3 4 2', expectedOutput: '6' },
      { name: 'Edge: Không liên thông', input: '4 2\n1 2 5\n3 4 7', expectedOutput: '-1', isEdgeCase: true },
      { name: 'Edge: N = 1', input: '1 0', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Sắp xếp tất cả cạnh theo trọng số `w` tăng dần.',
      'Duyệt từng cạnh `(u, v, w)`: nếu `dsu.unite(u, v)` thành công thì cộng `w` vào tổng và tăng số cạnh chọn được.',
      'Cuối cùng kiểm tra số cạnh đã chọn có đúng bằng `N - 1` không!'
    ],
    editorial: 'Thuật toán Kruskal kết hợp DSU siêu gọn: O(M log M). Đừng quên `long long` cho tổng trọng số.',
    starterCode: CPP_BASE
  },
  {
    id: 'td-03',
    code: 'DSA-39',
    fileName: 'arena_39_fenwick_range_sum.cpp',
    title: 'Truy vấn tổng đoạn & Cập nhật điểm (Fenwick / BIT)',
    topic: 'tree-ds',
    difficulty: 'medium',
    targetComplexity: 'O((N + Q) log N)',
    timeLimitMs: 1000,
    tags: ['Fenwick Tree', 'Segment Tree'],
    statement:
      'Cho mảng `N` số nguyên `a[1..N]` và `Q` thao tác:\n- `1 pos val`: gán `a[pos] = val`.\n- `2 l r`: tính tổng `a[l] + a[l+1] + ... + a[r]`.',
    inputFormat: 'Dòng 1: `N Q`.\nDòng 2: `N` số nguyên `a[1..N]`.\n`Q` dòng tiếp theo: `type x y`.',
    outputFormat: 'Kết quả của từng truy vấn loại 2 trên mỗi dòng.',
    constraints: ['1 ≤ N, Q ≤ 2×10^5', '-10^9 ≤ a[i], val ≤ 10^9'],
    tests: [
      { name: 'Sample #1', input: '5 4\n1 2 3 4 5\n2 1 5\n1 3 10\n2 2 4\n2 1 3', expectedOutput: '15\n16\n13' },
      { name: 'Edge: Cập nhật số âm', input: '3 3\n10 20 30\n1 2 -5\n2 1 3\n2 2 2', expectedOutput: '35\n-5', isEdgeCase: true }
    ],
    hints: [
      'Dùng Fenwick Tree (BIT) 1-indexed với hàm `add(pos, delta)` và `sum(i)`.',
      'Chú ý thao tác 1 là GÁN `a[pos] = val`, nên cần tính `delta = val - a[pos]`, cập nhật `a[pos] = val`, rồi gọi `bit.add(pos, delta)`.',
      'Tổng đoạn `[l, r]` là `bit.sum(r) - bit.sum(l - 1)`.'
    ],
    editorial: 'Fenwick Tree chỉ dài ~12 dòng code nhưng cực nhanh (hằng số nhỏ hơn Segment Tree 3 lần). Dùng `long long` để tránh tràn.',
    starterCode: CPP_BASE
  },
  {
    id: 'td-04',
    code: 'DSA-40',
    fileName: 'arena_40_tree_diameter.cpp',
    title: 'Đường kính của cây (Tree Diameter)',
    topic: 'tree-ds',
    difficulty: 'hard',
    targetComplexity: 'O(N)',
    timeLimitMs: 1000,
    tags: ['Tree', 'BFS', 'DFS'],
    statement:
      'Cho một cây gồm `N` đỉnh (`N - 1` cạnh). Đường kính của cây là khoảng cách lớn nhất (tính theo số cạnh) giữa hai đỉnh bất kỳ trên cây. Hãy tìm đường kính của cây.',
    inputFormat: 'Dòng 1: `N`.\n`N - 1` dòng tiếp theo: mỗi dòng `u v`.',
    outputFormat: 'Đường kính của cây.',
    constraints: ['1 ≤ N ≤ 2×10^5'],
    tests: [
      { name: 'Sample #1', input: '5\n1 2\n1 3\n3 4\n3 5', expectedOutput: '3' },
      { name: 'Sample #2 (Cây sao)', input: '5\n1 2\n1 3\n1 4\n1 5', expectedOutput: '2' },
      { name: 'Edge: N = 1', input: '1', expectedOutput: '0', isEdgeCase: true }
    ],
    hints: [
      'Định lý 2 lần BFS: chạy BFS lần 1 từ đỉnh bất kỳ (VD đỉnh 1) tìm đỉnh xa nhất `A`.',
      'Đỉnh `A` chắc chắn là một đầu mút của đường kính cây!',
      'Chạy BFS lần 2 từ đỉnh `A` — khoảng cách lớn nhất tìm được chính là đường kính của cây.'
    ],
    editorial: 'Kỹ thuật 2-BFS chạy đúng 2 lượt O(N), không sợ tràn recursion stack như DFS đệ quy với cây dây 2×10^5 đỉnh.',
    starterCode: CPP_BASE
  }
];
