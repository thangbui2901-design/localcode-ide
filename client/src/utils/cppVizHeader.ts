// Virtual `#include "viz.h"` header for live C++ Algorithm Visualization
// Compiles cleanly under C++11/14/17/20/23 with `-fno-exceptions -Wall -Wextra`.
// Emits compact JSON lines prefixed with `__CWY_VIZ__` to stderr (max 120 frames per run).

export const CPP_VIZ_HEADER = `#pragma once
#ifdef __cplusplus
#include <iostream>
#include <string>
#include <vector>
#include <utility>
#include <type_traits>

namespace __cwy_viz {

inline int& __frame_count() {
    static int cnt = 0;
    return cnt;
}

inline void __write_escaped(const std::string& s) {
    std::cerr << '"';
    for (char c : s) {
        if (c == '"' || c == '\\\\') std::cerr << '\\\\' << c;
        else if (c == '\\n') std::cerr << ' ';
        else std::cerr << c;
    }
    std::cerr << '"';
}

inline void __emit_label(const std::string& label) {
    std::cerr << ",\\"label\\":";
    __write_escaped(label);
}

template <typename T>
void array(const std::vector<T>& a, int hi1 = -1, int hi2 = -1, const std::string& label = "") {
    int& cnt = __frame_count();
    if (cnt >= 120) return;
    ++cnt;
    std::cerr << "__CWY_VIZ_{\\"kind\\":\\"array\\",\\"values\\":[";
    int lim = (int)a.size() < 48 ? (int)a.size() : 48;
    for (int i = 0; i < lim; ++i) {
        if (i) std::cerr << ',';
        std::cerr << a[i];
    }
    std::cerr << "],\\"hi\\":[";
    bool first = true;
    if (hi1 >= 0 && hi1 < lim) { std::cerr << hi1; first = false; }
    if (hi2 >= 0 && hi2 < lim && hi2 != hi1) {
        if (!first) std::cerr << ',';
        std::cerr << hi2;
    }
    std::cerr << "]";
    __emit_label(label);
    std::cerr << "}\\n";
}

template <typename T>
void raw_array(const T* a, int n, int hi1 = -1, int hi2 = -1, const std::string& label = "") {
    if (!a || n <= 0) return;
    int lim = n < 48 ? n : 48;
    std::vector<T> v(a, a + lim);
    array(v, hi1, hi2, label);
}

template <typename T>
void matrix(const std::vector<std::vector<T>>& mat, int activeR = -1, int activeC = -1, const std::string& label = "") {
    int& cnt = __frame_count();
    if (cnt >= 120) return;
    ++cnt;
    int rows = (int)mat.size() < 16 ? (int)mat.size() : 16;
    std::cerr << "__CWY_VIZ_{\\"kind\\":\\"matrix\\",\\"rows\\":[";
    for (int r = 0; r < rows; ++r) {
        if (r) std::cerr << ',';
        std::cerr << '[';
        int cols = (int)mat[r].size() < 16 ? (int)mat[r].size() : 16;
        for (int c = 0; c < cols; ++c) {
            if (c) std::cerr << ',';
            std::cerr << mat[r][c];
        }
        std::cerr << ']';
    }
    std::cerr << "],\\"active\\":[" << activeR << ',' << activeC << "]";
    __emit_label(label);
    std::cerr << "}\\n";
}

inline void graph(
    const std::vector<std::vector<int>>& adj,
    const std::vector<int>& dist = {},
    int activeNode = -1,
    const std::string& label = ""
) {
    int& cnt = __frame_count();
    if (cnt >= 120) return;
    ++cnt;
    int n = (int)adj.size() < 24 ? (int)adj.size() : 24;
    int startIdx = (n > 1 && adj[0].empty()) ? 1 : 0;
    std::cerr << "__CWY_VIZ_{\\"kind\\":\\"graph\\",\\"startIdx\\":" << startIdx << ",\\"n\\":" << n << ",\\"edges\\":[";
    bool firstEdge = true;
    for (int u = startIdx; u < n; ++u) {
        for (int v : adj[u]) {
            if (v < startIdx || v >= n) continue;
            if (!firstEdge) std::cerr << ',';
            firstEdge = false;
            std::cerr << '[' << u << ',' << v << ']';
        }
    }
    std::cerr << "],\\"dist\\":[";
    for (int i = 0; i < n; ++i) {
        if (i) std::cerr << ',';
        if (i < (int)dist.size()) std::cerr << dist[i];
        else std::cerr << -1;
    }
    std::cerr << "],\\"active\\":" << activeNode;
    __emit_label(label);
    std::cerr << "}\\n";
}

template <typename W>
void weighted_graph(
    const std::vector<std::vector<std::pair<int, W>>>& adj,
    const std::vector<W>& dist = {},
    int activeNode = -1,
    const std::string& label = ""
) {
    int& cnt = __frame_count();
    if (cnt >= 120) return;
    ++cnt;
    int n = (int)adj.size() < 24 ? (int)adj.size() : 24;
    int startIdx = (n > 1 && adj[0].empty()) ? 1 : 0;
    std::cerr << "__CWY_VIZ_{\\"kind\\":\\"graph\\",\\"startIdx\\":" << startIdx << ",\\"n\\":" << n << ",\\"edges\\":[";
    bool firstEdge = true;
    for (int u = startIdx; u < n; ++u) {
        for (const auto& e : adj[u]) {
            int v = e.first;
            if (v < startIdx || v >= n) continue;
            if (!firstEdge) std::cerr << ',';
            firstEdge = false;
            std::cerr << '[' << u << ',' << v << ',' << e.second << ']';
        }
    }
    std::cerr << "],\\"dist\\":[";
    for (int i = 0; i < n; ++i) {
        if (i) std::cerr << ',';
        if (i < (int)dist.size()) std::cerr << dist[i];
        else std::cerr << -1;
    }
    std::cerr << "],\\"active\\":" << activeNode;
    __emit_label(label);
    std::cerr << "}\\n";
}

} // namespace __cwy_viz

#ifdef CWY_NO_VIZ
#define viz_array(...) ((void)0)
#define viz_arr(...) ((void)0)
#define viz_matrix(...) ((void)0)
#define viz_graph(...) ((void)0)
#define viz_wgraph(...) ((void)0)
#else
#define viz_array(...) ::__cwy_viz::array(__VA_ARGS__)
#define viz_arr(...) ::__cwy_viz::raw_array(__VA_ARGS__)
#define viz_matrix(...) ::__cwy_viz::matrix(__VA_ARGS__)
#define viz_graph(...) ::__cwy_viz::graph(__VA_ARGS__)
#define viz_wgraph(...) ::__cwy_viz::weighted_graph(__VA_ARGS__)
#endif

#endif
`;

export type VizFrame =
  | {
      kind: 'array';
      values: number[];
      hi: number[];
      label: string;
    }
  | {
      kind: 'matrix';
      rows: number[][];
      active: [number, number];
      label: string;
    }
  | {
      kind: 'graph';
      startIdx: number;
      n: number;
      edges: Array<[number, number] | [number, number, number]>;
      dist: number[];
      active: number;
      label: string;
    };

const VIZ_PREFIX = '__CWY_VIZ_';

/**
 * Tách các dòng __CWY_VIZ_{...} khỏi stderr để nạp vào Algorithm Visualizer mà không làm bẩn Console.
 */
export function extractVizFramesFromStderr(stderrText: string): {
  cleanedStderr: string;
  frames: VizFrame[];
} {
  if (!stderrText || !stderrText.includes(VIZ_PREFIX)) {
    return { cleanedStderr: stderrText, frames: [] };
  }
  const frames: VizFrame[] = [];
  const keptLines: string[] = [];

  for (const line of stderrText.split('\n')) {
    const idx = line.indexOf(VIZ_PREFIX);
    if (idx !== -1) {
      const jsonPart = line.slice(idx + VIZ_PREFIX.length).trim();
      try {
        const parsed = JSON.parse(jsonPart) as VizFrame;
        if (parsed && (parsed.kind === 'array' || parsed.kind === 'matrix' || parsed.kind === 'graph')) {
          frames.push(parsed);
        }
      } catch {
        // Ignore malformed frame line
      }
      const before = line.slice(0, idx);
      if (before.trim()) keptLines.push(before);
    } else {
      keptLines.push(line);
    }
  }

  return {
    cleanedStderr: keptLines.join('\n'),
    frames
  };
}

export function inlineVirtualVizHeaderForCloud(
  source: string,
  hasUserVizHeader: boolean
): string {
  if (hasUserVizHeader) return source;
  if (!/^\s*#include\s+"viz\.h"\s*$/m.test(source)) return source;
  let injected = false;
  return source.replace(/^\s*#include\s+"viz\.h"\s*$/gm, () => {
    if (injected) return '';
    injected = true;
    return `// --- Code With You Virtual viz.h ---\n${CPP_VIZ_HEADER}\n// --- End viz.h ---`;
  });
}
