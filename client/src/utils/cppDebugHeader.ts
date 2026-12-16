// Virtual `#include "debug.h"` header injected into Offline Clang WASM & Cloud GCC compilations.
// Compiles cleanly with zero warnings under C++11/14/17/20/23 and `-fno-exceptions -Wall`.

export const CPP_DEBUG_HEADER = `#pragma once
#ifdef __cplusplus
#include <iostream>
#include <string>
#include <utility>
#include <tuple>
#include <vector>
#include <array>
#include <deque>
#include <list>
#include <set>
#include <map>
#include <unordered_set>
#include <unordered_map>
#include <queue>
#include <stack>
#include <type_traits>

namespace __cwy_dbg {

inline void __print(bool x) { std::cerr << (x ? "true" : "false"); }
inline void __print(char x) { std::cerr << '\\'' << x << '\\''; }
inline void __print(const char* x) { std::cerr << '"' << (x ? x : "null") << '"'; }
inline void __print(const std::string& x) { std::cerr << '"' << x << '"'; }

template <typename T, typename std::enable_if<std::is_arithmetic<T>::value, int>::type = 0>
inline void __print(T x) { std::cerr << x; }

template <typename A, typename B>
void __print(const std::pair<A, B>& p);

template <typename T, typename std::enable_if<!std::is_arithmetic<T>::value, int>::type = 0>
auto __print(const T& container) -> decltype(container.begin(), container.end(), void());

template <typename T>
void __print(std::queue<T> q);

template <typename T>
void __print(std::stack<T> st);

template <typename T, typename C, typename Cmp>
void __print(std::priority_queue<T, C, Cmp> pq);

template <typename Tuple, std::size_t... Idx>
void __print_tuple_impl(const Tuple& t, std::index_sequence<Idx...>) {
    std::cerr << '(';
    bool first = true;
    using swallow = int[];
    (void)swallow{0, ((void)(std::cerr << (first ? "" : ", "), first = false, __print(std::get<Idx>(t))), 0)...};
    std::cerr << ')';
}

template <typename... Args>
void __print(const std::tuple<Args...>& t) {
    __print_tuple_impl(t, std::index_sequence_for<Args...>{});
}

template <typename A, typename B>
void __print(const std::pair<A, B>& p) {
    std::cerr << '(';
    __print(p.first);
    std::cerr << ", ";
    __print(p.second);
    std::cerr << ')';
}

template <typename T, typename std::enable_if<!std::is_arithmetic<T>::value, int>::type>
auto __print(const T& container) -> decltype(container.begin(), container.end(), void()) {
    std::cerr << '[';
    bool first = true;
    int count = 0;
    for (const auto& el : container) {
        if (!first) std::cerr << ", ";
        first = false;
        if (count >= 40) {
            std::cerr << "... (" << container.size() << " items)";
            break;
        }
        __print(el);
        ++count;
    }
    std::cerr << ']';
}

template <typename T>
void __print(std::queue<T> q) {
    std::cerr << "queue[";
    bool first = true;
    while (!q.empty()) {
        if (!first) std::cerr << ", ";
        first = false;
        __print(q.front());
        q.pop();
    }
    std::cerr << ']';
}

template <typename T>
void __print(std::stack<T> st) {
    std::vector<T> elems;
    while (!st.empty()) {
        elems.push_back(st.top());
        st.pop();
    }
    std::cerr << "stack[top-> ";
    for (std::size_t i = 0; i < elems.size(); ++i) {
        if (i) std::cerr << ", ";
        __print(elems[i]);
    }
    std::cerr << ']';
}

template <typename T, typename C, typename Cmp>
void __print(std::priority_queue<T, C, Cmp> pq) {
    std::cerr << "pq[top-> ";
    bool first = true;
    while (!pq.empty()) {
        if (!first) std::cerr << ", ";
        first = false;
        __print(pq.top());
        pq.pop();
    }
    std::cerr << ']';
}

inline void __dbg_out(int line, const char* names) {
    (void)line;
    (void)names;
}

template <typename T>
void __dbg_print_named(const char* names, const T& val) {
    const char* s = names;
    while (*s == ' ') ++s;
    std::cerr << s << " = ";
    __print(val);
}

template <typename T, typename... Rest>
void __dbg_print_named(const char* names, const T& val, const Rest&... rest) {
    const char* s = names;
    while (*s == ' ') ++s;
    int depth = 0;
    const char* comma = s;
    while (*comma) {
        if (*comma == '(' || *comma == '[' || *comma == '{' || *comma == '<') ++depth;
        else if (*comma == ')' || *comma == ']' || *comma == '}' || *comma == '>') --depth;
        else if (*comma == ',' && depth == 0) break;
        ++comma;
    }
    std::cerr.write(s, comma - s);
    std::cerr << " = ";
    __print(val);
    std::cerr << " | ";
    __dbg_print_named(*comma ? comma + 1 : comma, rest...);
}

template <typename... Args>
void __dbg_line(int line, const char* names, const Args&... args) {
    std::cerr << "[DBG] L" << line << " | ";
    __dbg_print_named(names, args...);
    std::cerr << '\\n';
}

template <typename T>
void __dbg_array(int line, const char* name, const T* arr, int n) {
    std::cerr << "[DBG] L" << line << " | " << name << "[0.." << (n > 0 ? n - 1 : 0) << "] = [";
    int lim = n < 40 ? n : 40;
    for (int i = 0; i < lim; ++i) {
        if (i) std::cerr << ", ";
        __print(arr[i]);
    }
    if (n > lim) std::cerr << ", ... (" << n << " items)";
    std::cerr << "]\\n";
}

} // namespace __cwy_dbg

#ifdef LOCAL
#define dbg(...) ::__cwy_dbg::__dbg_line(__LINE__, #__VA_ARGS__, __VA_ARGS__)
#define dbg_arr(arr, n) ::__cwy_dbg::__dbg_array(__LINE__, #arr, (arr), (int)(n))
#else
#define dbg(...) ((void)0)
#define dbg_arr(arr, n) ((void)0)
#endif

#else
#include <stdio.h>
#ifdef LOCAL
#define dbg_c(fmt, ...) fprintf(stderr, "[DBG] L%d | " fmt "\\n", __LINE__, ##__VA_ARGS__)
#else
#define dbg_c(fmt, ...) ((void)0)
#endif
#endif
`;

/**
 * Inlines virtual `debug.h` for cloud compilers (Godbolt / Wandbox) when the user writes `#include "debug.h"`
 * and does not have their own local `debug.h` file in the workspace.
 */
export function inlineVirtualDebugHeaderForCloud(
  source: string,
  hasUserDebugHeader: boolean
): string {
  if (hasUserDebugHeader) return source;
  if (!/^\s*#include\s+"debug\.h"\s*$/m.test(source)) return source;
  let injected = false;
  return source.replace(/^\s*#include\s+"debug\.h"\s*$/gm, () => {
    if (injected) return '';
    injected = true;
    return `// --- Code With You Virtual debug.h ---\n${CPP_DEBUG_HEADER}\n// --- End debug.h ---`;
  });
}
