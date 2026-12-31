```mermaid
flowchart TD
    A["输入: urls: string[]"] --> B["过滤空值"]

    %% ===== 子过程: parseUrl =====
    B --> P1
    subgraph PARSE["① parseUrl 解析"]
        P1["匹配 protocol://"] --> P2["切出 query（? 之后）"]
        P2 --> P3["去掉 #hash"]
        P3 --> P4["第一个 / 前为 host，后为 path"]
        P4 --> P5["host.split('.') → hostParts<br/>path.split('/') → pathParts<br/>query.split('&') → queryParams"]
    end
    P5 --> C["得到 ParsedUrl[]"]

    %% ===== 分组 =====
    C --> D["按 host 完整字符串分组<br/>C1: 不同 host 不合并"]
    D --> E{"遍历每个 host 组"}
    E --> F["按 pathParts.length + query key 序列<br/>再分组 (byShape)"]
    F --> G{"遍历每个 shape 子组"}

    %% ===== 子过程: buildGroupPattern =====
    G --> H1
    subgraph BUILD["② buildGroupPattern 逐位归纳"]
        H1["out = []<br/>push protocol:// + esc(host)"] --> H2{"遍历 path 第 i 段"}
        H2 --> H3["col = 各样本 pathParts[i]<br/>present = 非 null 项"]
        H3 --> H4["induceCompound(present)"]
        H4 --> H2
        H2 -->|遍历完| H5["out.push('/' + pathPatterns.join('/'))"]
        H5 --> H6{"有 query?"}
        H6 -->|是| H7["按 key 对齐逐参数 induceColumn<br/>缺失参数用 (?:...)? 包裹"]
        H6 -->|否| H8["跳过"]
        H7 --> H9["返回 '^' + out.join('') + '$'"]
        H8 --> H9
    end
    H9 --> I["stripBoundedQuantifiers<br/>去有限量词 (C2)"]

    %% ===== 子过程: induceCompound =====
    H4 -.调用.-> K1
    subgraph COMPOUND["③ induceCompound 复合切分"]
        K1["whole = induceColumn(tokens)"] --> K2{"whole !== null?"}
        K2 -->|是| K3["返回 whole"]
        K2 -->|否| K4["splitToken 递归切分<br/>按列对齐逐列 induceColumn"]
        K4 --> K5["mergeAdjacent<br/>合并相邻字符集 / 去重 .*?"]
        K5 --> K6["合并 \\d+ - \\d+ → \\d+-\\d+"]
        K6 --> K7{"result.length > avgLen * 2 ?"}
        K7 -->|是| K8["返回 '.*?'<br/>防过度切分"]
        K7 -->|否| K9["返回 result"]
    end
    K3 -.返回.-> H4
    K9 -.返回.-> H4

    %% ===== 子过程: induceColumn =====
    K1 -.调用.-> L1
    H7 -.调用.-> L1
    subgraph COLUMN["④ induceColumn 规则优先级"]
        L1["uniq = 去重非空"] --> L2{"uniq.length === 0?"}
        L2 -->|是| L3["返回 ''"]
        L2 -->|否| L4{"uniq.length === 1?"}
        L4 -->|是| L5["返回 esc(uniq[0])<br/>默认不泛化"]
        L4 -->|否| L6{"全部匹配 ^\\d+-\\d+$ ?"}
        L6 -->|是| L7["返回 '\\d+-\\d+'"]
        L6 -->|否| L8{"全部纯数字?"}
        L8 -->|是| L9["返回 '\\d+'"]
        L8 -->|否| L10{"全部 hex 非纯数字?"}
        L10 -->|是| L11["返回 '[0-9a-f]+'"]
        L10 -->|否| L12{"全部字母数字?"}
        L12 -->|是| L13["返回 '[A-Za-z0-9]+'"]
        L12 -->|否| L14{"全部扩展名?"}
        L14 -->|是| L15["返回 '(?:ext1|ext2|...)'"]
        L14 -->|否| L16["返回 null<br/>交给递归切分"]
    end
    L3 -.返回.-> K1
    L5 -.返回.-> K1
    L7 -.返回.-> K1
    L9 -.返回.-> K1
    L11 -.返回.-> K1
    L13 -.返回.-> K1
    L15 -.返回.-> K1
    L16 -.返回 null.-> K1

    %% ===== 收尾 =====
    I --> J["new RegExp(pattern)"]
    J --> M["自检: samples.every(regex.test)"]
    M --> N["push { pattern, regex, samples, ok }"]
    N --> G
    G -->|遍历完| E
    E -->|遍历完| O["输出 UrlRegexGroup[]"]

    %% ===== 样式 =====
    classDef entry fill:#e8f4ff,stroke:#2b7de9,color:#123;
    classDef exit fill:#e9fbe9,stroke:#2e9e3e,color:#123;
    classDef group fill:#fff7e6,stroke:#d99a1c,color:#123;
    class A entry;
    class O exit;
    class PARSE,BUILD,COMPOUND,COLUMN group;
    ```