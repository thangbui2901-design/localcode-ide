import * as monaco from 'monaco-editor';

interface CompletionSeed {
  label: string;
  insertText: string;
  detail: string;
  kind: 'keyword' | 'function' | 'class' | 'snippet' | 'method';
  snippet?: boolean;
}

const JAVA_SEEDS: CompletionSeed[] = [
  { label: 'System.out.println', insertText: 'System.out.println(${1:});', detail: 'In ra kèm xuống dòng', kind: 'method', snippet: true },
  { label: 'System.out.printf', insertText: 'System.out.printf("${1:%s\\n}", ${2:val});', detail: 'In theo định dạng', kind: 'method', snippet: true },
  { label: 'System.out.print', insertText: 'System.out.print(${1:});', detail: 'In không xuống dòng', kind: 'method', snippet: true },
  { label: 'Scanner', insertText: 'Scanner sc = new Scanner(System.in);', detail: 'java.util.Scanner', kind: 'class', snippet: true },
  { label: 'BufferedReader', insertText: 'BufferedReader br = new BufferedReader(new InputStreamReader(System.in));', detail: 'java.io.BufferedReader', kind: 'class', snippet: true },
  { label: 'ArrayList', insertText: 'ArrayList<${1:String}> ${2:list} = new ArrayList<>();', detail: 'java.util.ArrayList', kind: 'class', snippet: true },
  { label: 'LinkedList', insertText: 'LinkedList<${1:Integer}> ${2:list} = new LinkedList<>();', detail: 'java.util.LinkedList', kind: 'class', snippet: true },
  { label: 'HashMap', insertText: 'HashMap<${1:String}, ${2:Integer}> ${3:map} = new HashMap<>();', detail: 'java.util.HashMap', kind: 'class', snippet: true },
  { label: 'TreeMap', insertText: 'TreeMap<${1:String}, ${2:Integer}> ${3:map} = new TreeMap<>();', detail: 'java.util.TreeMap', kind: 'class', snippet: true },
  { label: 'HashSet', insertText: 'HashSet<${1:Integer}> ${2:set} = new HashSet<>();', detail: 'java.util.HashSet', kind: 'class', snippet: true },
  { label: 'PriorityQueue', insertText: 'PriorityQueue<${1:Integer}> ${2:pq} = new PriorityQueue<>();', detail: 'java.util.PriorityQueue (Min-Heap)', kind: 'class', snippet: true },
  { label: 'ArrayDeque', insertText: 'ArrayDeque<${1:Integer}> ${2:dq} = new ArrayDeque<>();', detail: 'java.util.ArrayDeque (Stack/Queue)', kind: 'class', snippet: true },
  { label: 'StringBuilder', insertText: 'StringBuilder ${1:sb} = new StringBuilder();', detail: 'java.lang.StringBuilder', kind: 'class', snippet: true },
  { label: 'Collections.sort', insertText: 'Collections.sort(${1:list});', detail: 'Sắp xếp List', kind: 'method', snippet: true },
  { label: 'Arrays.sort', insertText: 'Arrays.sort(${1:arr});', detail: 'Sắp xếp mảng', kind: 'method', snippet: true },
  { label: 'Integer.parseInt', insertText: 'Integer.parseInt(${1:str})', detail: 'Chuyển String -> int', kind: 'method', snippet: true },
  { label: 'Double.parseDouble', insertText: 'Double.parseDouble(${1:str})', detail: 'Chuyển String -> double', kind: 'method', snippet: true },
  { label: 'try-catch', insertText: 'try {\n    ${1:}\n} catch (Exception e) {\n    e.printStackTrace();\n}', detail: 'Bắt ngoại lệ', kind: 'snippet', snippet: true },
  { label: 'foreach', insertText: 'for (${1:var} ${2:item} : ${3:collection}) {\n    ${4:}\n}', detail: 'Enhanced for loop', kind: 'snippet', snippet: true },
  { label: '@Override', insertText: '@Override\npublic ${1:String} ${2:toString}() {\n    ${3:return "";}\n}', detail: 'Ghi đè phương thức lớp cha', kind: 'snippet', snippet: true },
  { label: 'interface', insertText: 'interface ${1:Name} {\n    ${2:}\n}', detail: 'Khai báo Java Interface', kind: 'keyword', snippet: true },
  { label: 'record', insertText: 'record ${1:Point}(${2:int x, int y}) {}', detail: 'Java 16+ immutable record', kind: 'keyword', snippet: true },
  { label: 'Comparator.comparing', insertText: 'Comparator.comparing(${1:Item::getValue})', detail: 'So sánh theo thuộc tính', kind: 'method', snippet: true },
  { label: 'stream().filter', insertText: 'stream()\n    .filter(${1:x -> true})\n    .toList()', detail: 'Java Stream API', kind: 'method', snippet: true }
];

const CSHARP_SEEDS: CompletionSeed[] = [
  { label: 'Console.WriteLine', insertText: 'Console.WriteLine(${1:});', detail: 'In ra kèm xuống dòng', kind: 'method', snippet: true },
  { label: 'Console.Write', insertText: 'Console.Write(${1:});', detail: 'In không xuống dòng', kind: 'method', snippet: true },
  { label: 'Console.ReadLine', insertText: 'Console.ReadLine() ?? ""', detail: 'Đọc 1 dòng stdin (an toàn null)', kind: 'method', snippet: true },
  { label: 'List', insertText: 'var ${1:list} = new List<${2:int}>();', detail: 'System.Collections.Generic.List<T>', kind: 'class', snippet: true },
  { label: 'Dictionary', insertText: 'var ${1:dict} = new Dictionary<${2:string}, ${3:int}>();', detail: 'System.Collections.Generic.Dictionary<K,V>', kind: 'class', snippet: true },
  { label: 'HashSet', insertText: 'var ${1:set} = new HashSet<${2:int}>();', detail: 'System.Collections.Generic.HashSet<T>', kind: 'class', snippet: true },
  { label: 'StringBuilder', insertText: 'var ${1:sb} = new StringBuilder();', detail: 'System.Text.StringBuilder', kind: 'class', snippet: true },
  { label: 'Where', insertText: 'Where(${1:x => x > 0})', detail: 'LINQ · Lọc phần tử thỏa điều kiện', kind: 'method', snippet: true },
  { label: 'Select', insertText: 'Select(${1:x => x})', detail: 'LINQ · Biến đổi từng phần tử', kind: 'method', snippet: true },
  { label: 'OrderBy', insertText: 'OrderBy(${1:x => x})', detail: 'LINQ · Sắp xếp tăng dần', kind: 'method', snippet: true },
  { label: 'OrderByDescending', insertText: 'OrderByDescending(${1:x => x})', detail: 'LINQ · Sắp xếp giảm dần', kind: 'method', snippet: true },
  { label: 'GroupBy', insertText: 'GroupBy(${1:x => x.Key})', detail: 'LINQ · Nhóm theo khóa', kind: 'method', snippet: true },
  { label: 'FirstOrDefault', insertText: 'FirstOrDefault(${1:x => true})', detail: 'LINQ · Lấy phần tử đầu hoặc null/default', kind: 'method', snippet: true },
  { label: 'ToList', insertText: 'ToList()', detail: 'LINQ · Chuyển thành List<T>', kind: 'method', snippet: true },
  { label: 'Any', insertText: 'Any(${1:x => true})', detail: 'LINQ · Kiểm tra có ít nhất 1 phần tử', kind: 'method', snippet: true },
  { label: 'All', insertText: 'All(${1:x => true})', detail: 'LINQ · Kiểm tra mọi phần tử đều thỏa', kind: 'method', snippet: true },
  { label: 'Average', insertText: 'Average(${1:x => x})', detail: 'LINQ · Tính trung bình cộng', kind: 'method', snippet: true },
  { label: 'Sum', insertText: 'Sum(${1:x => x})', detail: 'LINQ · Tính tổng', kind: 'method', snippet: true },
  { label: 'int.TryParse', insertText: 'int.TryParse(${1:input}, out int ${2:value})', detail: 'Parse số nguyên an toàn không lỗi', kind: 'method', snippet: true },
  { label: 'string.Join', insertText: 'string.Join("${1:, }", ${2:items})', detail: 'Nối mảng/List thành chuỗi', kind: 'method', snippet: true },
  { label: 'record', insertText: 'record ${1:Student}(${2:string Id, string Name, double Gpa});', detail: 'C# 9+ Record class ngắn gọn', kind: 'keyword', snippet: true },
  { label: 'foreach', insertText: 'foreach (var ${1:item} in ${2:collection})\n{\n    ${3:}\n}', detail: 'Vòng lặp foreach C#', kind: 'snippet', snippet: true },
  { label: 'prop', insertText: 'public ${1:string} ${2:Name} { get; set; } = ${3:""};', detail: 'Auto-implemented property', kind: 'snippet', snippet: true },
  { label: 'async Task', insertText: 'async Task ${1:RunAsync}()\n{\n    ${2:await Task.Delay(100);}\n}', detail: 'Hàm bất đồng bộ .NET', kind: 'snippet', snippet: true },
  { label: 'using System.Linq;', insertText: 'using System.Linq;', detail: 'Bật LINQ extension methods', kind: 'keyword' }
];

const SQL_SEEDS: CompletionSeed[] = [
  { label: 'SELECT', insertText: 'SELECT ${1:*}\nFROM ${2:table_name}\nWHERE ${3:1 = 1};', detail: 'Truy vấn dữ liệu', kind: 'keyword', snippet: true },
  { label: 'SELECT DISTINCT', insertText: 'SELECT DISTINCT ${1:col}\nFROM ${2:table_name};', detail: 'Lọc bỏ giá trị trùng', kind: 'keyword', snippet: true },
  { label: 'INNER JOIN', insertText: 'INNER JOIN ${1:other_table} ON ${2:a.id = b.a_id}', detail: 'Kết nối trong (khớp 2 bảng)', kind: 'keyword', snippet: true },
  { label: 'LEFT JOIN', insertText: 'LEFT JOIN ${1:other_table} ON ${2:a.id = b.a_id}', detail: 'Giữ toàn bộ bảng bên trái', kind: 'keyword', snippet: true },
  { label: 'GROUP BY', insertText: 'GROUP BY ${1:col}\nHAVING ${2:COUNT(*) > 1}', detail: 'Nhóm dòng & lọc nhóm', kind: 'keyword', snippet: true },
  { label: 'ORDER BY', insertText: 'ORDER BY ${1:col} ${2|DESC,ASC|}', detail: 'Sắp xếp kết quả', kind: 'keyword', snippet: true },
  { label: 'LIMIT', insertText: 'LIMIT ${1:10}', detail: 'Giới hạn số dòng trả về', kind: 'keyword', snippet: true },
  { label: 'CREATE TABLE', insertText: 'CREATE TABLE ${1:table_name} (\n    id INTEGER PRIMARY KEY AUTOINCREMENT,\n    ${2:name} TEXT NOT NULL\n);', detail: 'Tạo bảng mới', kind: 'keyword', snippet: true },
  { label: 'FOREIGN KEY', insertText: 'FOREIGN KEY (${1:ref_id}) REFERENCES ${2:parent_table}(${3:id})', detail: 'Ràng buộc khóa ngoại', kind: 'keyword', snippet: true },
  { label: 'INSERT INTO', insertText: 'INSERT INTO ${1:table_name} (${2:col1, col2})\nVALUES (${3:val1, val2});', detail: 'Thêm bản ghi mới', kind: 'keyword', snippet: true },
  { label: 'UPDATE', insertText: 'UPDATE ${1:table_name}\nSET ${2:col = val}\nWHERE ${3:id = 1};', detail: 'Cập nhật dữ liệu', kind: 'keyword', snippet: true },
  { label: 'DELETE FROM', insertText: 'DELETE FROM ${1:table_name}\nWHERE ${2:id = 1};', detail: 'Xóa bản ghi', kind: 'keyword', snippet: true },
  { label: 'CREATE VIEW', insertText: 'CREATE VIEW ${1:v_name} AS\nSELECT ${2:*}\nFROM ${3:table_name};', detail: 'Tạo bảng ảo (View)', kind: 'keyword', snippet: true },
  { label: 'WITH (CTE)', insertText: 'WITH ${1:cte_name} AS (\n    SELECT ${2:*}\n    FROM ${3:table_name}\n)\nSELECT * FROM ${1:cte_name};', detail: 'Common Table Expression', kind: 'snippet', snippet: true },
  { label: 'CASE WHEN', insertText: 'CASE\n    WHEN ${1:cond} THEN ${2:\'A\'}\n    ELSE ${3:\'B\'}\nEND', detail: 'Biểu thức rẽ nhánh SQL', kind: 'snippet', snippet: true },
  { label: 'COUNT(*)', insertText: 'COUNT(${1:*})', detail: 'Đếm số dòng', kind: 'function', snippet: true },
  { label: 'AVG', insertText: 'AVG(${1:col})', detail: 'Giá trị trung bình', kind: 'function', snippet: true },
  { label: 'SUM', insertText: 'SUM(${1:col})', detail: 'Tổng giá trị cột', kind: 'function', snippet: true },
  { label: 'ROUND', insertText: 'ROUND(${1:val}, ${2:2})', detail: 'Làm tròn số thập phân', kind: 'function', snippet: true },
  { label: 'COALESCE', insertText: 'COALESCE(${1:col}, ${2:0})', detail: 'Trả giá trị mặc định nếu NULL', kind: 'function', snippet: true },
  { label: 'BETWEEN', insertText: 'BETWEEN ${1:a} AND ${2:b}', detail: 'Trong khoảng [a, b]', kind: 'keyword', snippet: true },
  { label: 'LIKE', insertText: "LIKE '%${1:keyword}%'", detail: 'Tìm khớp mẫu chuỗi', kind: 'keyword', snippet: true },
  { label: 'PRIMARY KEY', insertText: 'PRIMARY KEY', detail: 'Khóa chính', kind: 'keyword' },
  { label: 'NOT NULL', insertText: 'NOT NULL', detail: 'Không cho phép NULL', kind: 'keyword' },
  { label: 'HAVING', insertText: 'HAVING ${1:COUNT(*) >= 1}', detail: 'Lọc sau GROUP BY', kind: 'keyword', snippet: true }
];

const REACT_TS_SEEDS: CompletionSeed[] = [
  { label: 'useState', insertText: 'const [${1:state}, set${1/(.*)/${1:/capitalize}/}] = useState<${2:string}>(${3:""});', detail: 'React Hook · Quản lý state', kind: 'function', snippet: true },
  { label: 'useEffect', insertText: 'useEffect(() => {\n  ${1:}\n}, [${2:}]);', detail: 'React Hook · Side effects', kind: 'function', snippet: true },
  { label: 'useMemo', insertText: 'const ${1:memoized} = useMemo(() => {\n  return ${2:null};\n}, [${3:}]);', detail: 'React Hook · Ghi nhớ giá trị tính toán', kind: 'function', snippet: true },
  { label: 'useCallback', insertText: 'const ${1:handler} = useCallback((${2:}) => {\n  ${3:}\n}, [${4:}]);', detail: 'React Hook · Ghi nhớ hàm callback', kind: 'function', snippet: true },
  { label: 'useRef', insertText: 'const ${1:ref} = useRef<${2:HTMLDivElement | null}>(null);', detail: 'React Hook · Tham chiếu DOM/giá trị', kind: 'function', snippet: true },
  { label: 'useContext', insertText: 'const ${1:ctx} = useContext(${2:MyContext});', detail: 'React Hook · Đọc Context', kind: 'function', snippet: true },
  { label: 'interface', insertText: 'interface ${1:Props} {\n  ${2:id}: ${3:string};\n}', detail: 'TypeScript Interface', kind: 'keyword', snippet: true },
  { label: 'type', insertText: 'type ${1:Alias} = ${2:string | number};', detail: 'TypeScript Type Alias', kind: 'keyword', snippet: true },
  { label: 'React.FC', insertText: 'export const ${1:Component}: React.FC<${2:Props}> = ({ ${3:} }) => {\n  return (\n    <div>${4:}</div>\n  );\n};', detail: 'React Function Component với TypeScript', kind: 'snippet', snippet: true },
  { label: 'React.FormEvent', insertText: '(e: React.FormEvent<HTMLFormElement>) => {\n  e.preventDefault();\n  ${1:}\n}', detail: 'Kiểu sự kiện submit form', kind: 'class', snippet: true },
  { label: 'React.ChangeEvent', insertText: '(e: React.ChangeEvent<HTMLInputElement>) => ${1:setValue(e.target.value)}', detail: 'Kiểu sự kiện onChange input', kind: 'class', snippet: true },
  { label: 'Record<K, V>', insertText: 'Record<${1:string}, ${2:unknown}>', detail: 'TypeScript utility type', kind: 'class', snippet: true },
  { label: 'Partial<T>', insertText: 'Partial<${1:T}>', detail: 'Biến mọi thuộc tính thành optional', kind: 'class', snippet: true },
  { label: 'Promise<T>', insertText: 'Promise<${1:void}>', detail: 'Kiểu bất đồng bộ Promise', kind: 'class', snippet: true },
  { label: 'async function', insertText: 'async function ${1:fetchData}(): Promise<${2:void}> {\n  ${3:}\n}', detail: 'Hàm async TypeScript', kind: 'snippet', snippet: true },
  { label: 'console.table', insertText: 'console.table(${1:items});', detail: 'In mảng object dạng bảng', kind: 'method', snippet: true }
];

function mapKind(kind: CompletionSeed['kind']): monaco.languages.CompletionItemKind {
  switch (kind) {
    case 'keyword':
      return monaco.languages.CompletionItemKind.Keyword;
    case 'function':
      return monaco.languages.CompletionItemKind.Function;
    case 'class':
      return monaco.languages.CompletionItemKind.Class;
    case 'method':
      return monaco.languages.CompletionItemKind.Method;
    default:
      return monaco.languages.CompletionItemKind.Snippet;
  }
}

let registered = false;

export function registerCurriculumLanguageCompletions(): void {
  if (registered) return;
  registered = true;

  const entries: Array<{ lang: string; seeds: CompletionSeed[]; triggerChars?: string[] }> = [
    { lang: 'java', seeds: JAVA_SEEDS, triggerChars: ['.', '@'] },
    { lang: 'csharp', seeds: CSHARP_SEEDS, triggerChars: ['.'] },
    { lang: 'sql', seeds: SQL_SEEDS },
    { lang: 'typescript', seeds: REACT_TS_SEEDS, triggerChars: ['.', '<'] },
    { lang: 'javascript', seeds: REACT_TS_SEEDS, triggerChars: ['.', '<'] }
  ];

  for (const entry of entries) {
    try {
      monaco.languages.registerCompletionItemProvider(entry.lang, {
        triggerCharacters: entry.triggerChars,
        provideCompletionItems(model, position) {
          const word = model.getWordUntilPosition(position);
          const range: monaco.IRange = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn
          };
          return {
            suggestions: entry.seeds.map((item, idx) => ({
              label: item.label,
              kind: mapKind(item.kind),
              detail: item.detail,
              insertText: item.insertText,
              insertTextRules: item.snippet
                ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
                : undefined,
              range,
              sortText: `1_cur_${String(idx).padStart(3, '0')}`
            }))
          };
        }
      });
    } catch {
      // Ignore if Monaco language isn't mounted yet
    }
  }
}
