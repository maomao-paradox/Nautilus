import React, { useState, useEffect, useRef } from "react"; // 确保引入了 useRef, useEffect

// 简单的树形节点类型
interface TreeNode {
  id: string;
  label: string;
  children: TreeNode[];
}

export function TreeView({
  data,
  selectedId,
  onSelect,
}: {
  data: TreeNode[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ul style={{ listStyle: "none", paddingLeft: 0, margin: 0 }}>
      {data.map((node) => (
        <TreeNodeItem
          key={node.id}
          node={node}
          level={0}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </ul>
  );
}

export function TreeNodeItem({
  node,
  level,
  selectedId,
  onSelect,
}: {
  node: TreeNode;
  level: number;
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(true); // 默认展开
  const hasChildren = node.children && node.children.length > 0;
  const isSelected = selectedId === node.id;
  // 新增：创建一个 ref 指向当前节点
  const itemRef = useRef<HTMLDivElement>(null);
  // 新增：当该节点被选中时，自动滚动到视口内
  useEffect(() => {
    if (isSelected && itemRef.current) {
      itemRef.current.scrollIntoView({
        behavior: "smooth", // 平滑滚动
        block: "center", // 尽量滚动到视口中间
      });

      // 同时确保父节点是展开的
      if (hasChildren && !expanded) {
        setExpanded(true);
      }
    }
  }, [isSelected, hasChildren, expanded]);

  return (
    <li style={{ margin: "4px 0" }}>
      <div
        ref={itemRef} // 绑定 ref
        style={{
          padding: "4px 8px",
          paddingLeft: `${level * 16 + 8}px`,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          fontSize: "13px",
          backgroundColor: isSelected
            ? "rgba(0, 255, 102, 0.15)"
            : "transparent", // 高亮背景也改绿
          color: isSelected ? "#00ff66" : "rgba(0, 234, 255, 0.7)", // 高亮文字改绿
          borderRadius: "4px",
          transition: "all 0.2s",
          textShadow: isSelected ? "0 0 8px rgba(0, 255, 102, 0.8)" : "none",
        }}
        onClick={() => {
          onSelect(node.id);
          if (hasChildren) setExpanded(!expanded);
        }}
      >
        {/* 展开/折叠图标 */}
        <span
          style={{
            width: "16px",
            display: "inline-block",
            fontSize: "10px",
            opacity: hasChildren ? 1 : 0,
          }}
        >
          {hasChildren && (expanded ? "▼" : "▶")}
        </span>
        {node.label}
      </div>

      {/* 递归渲染子节点 */}
      {hasChildren && expanded && (
        <ul style={{ listStyle: "none", paddingLeft: 0, margin: 0 }}>
          {node.children.map((child) => (
            <TreeNodeItem
              key={child.id}
              node={child}
              level={level + 1}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
