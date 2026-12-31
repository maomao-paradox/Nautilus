import { useReactTable, getCoreRowModel } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef } from "react";
import toast from "@nightingale/document-api/toast";
import "./study-table.scss";

function VirtualGrid({ data, columns }: { data: any[]; columns: any[] }) {
  const tableContainerRef = useRef(null);
  const headerHeight = 40; // 表头高度

  // 创建表格实例（如果需要用到表格功能）
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  // 行虚拟化
  const rowVirtualizer = useVirtualizer({
    count: data.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => 40,
    overscan: 5,
    paddingStart: headerHeight,
  });

  // 列虚拟化
  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    count: columns.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => 150,
    overscan: 3,
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const virtualColumns = columnVirtualizer.getVirtualItems();

  // 计算总尺寸
  const totalWidth = columnVirtualizer.getTotalSize();
  const totalHeight = headerHeight + rowVirtualizer.getTotalSize();

  // 获取所有列信息（包含 accessorKey）
  const tableColumns = table.getAllColumns();

  return (
    <div ref={tableContainerRef} className="virtual-table-container">
      <div
        style={{ width: totalWidth, height: totalHeight, position: "relative" }}
      >
        {/* ========== 固定表头 ========== */}
        <div className="virtual-header">
          {virtualColumns.map((virtualCol) => {
            const column = columns[virtualCol.index];
            return (
              <div
                key={virtualCol.key}
                className="virtual-header-cell"
                style={{
                  left: virtualCol.start,
                  width: virtualCol.size,
                }}
              >
                {column.header || column.accessorKey}
              </div>
            );
          })}
        </div>
        {virtualRows.map((virtualRow) => {
          const row = data[virtualRow.index];
          return (
            <div
              className="virtual-row"
              key={virtualRow.key}
              style={{
                transform: `translateY(${virtualRow.start}px)`,
                height: virtualRow.size,
              }}
            >
              {virtualColumns.map((virtualCol) => {
                const column = tableColumns[virtualCol.index];
                // 使用 accessorKey 或 accessorFn 获取数据
                const value = column
                  ? typeof column.columnDef.accessorKey === "string"
                    ? row[column.columnDef.accessorKey]
                    : column.columnDef.accessorFn?.(row)
                  : "测试数据";

                return (
                  <div
                    key={virtualCol.key}
                    className="virtual-cell"
                    onClick={() => toast.success(value || "测试数据")}
                    style={{
                      left: virtualCol.start,
                      width: virtualCol.size,
                    }}
                  >
                    {value || "测试数据"}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default VirtualGrid;
