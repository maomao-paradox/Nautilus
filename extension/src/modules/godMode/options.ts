export const channel = "nautilus-god-mode";
export const elements = {
  input: "单行输入框",
  textarea: "多行输入框",
  editable: "可编辑区域",
  select: "下拉框",
  button: "按钮",
  choice: "单选 / 复选框",
  link: "链接",
  image: "图片（仅悬停）",
};
export const attributes = {
  type: "元素类型",
  id: "ID",
  name: "Name",
  classes: "Class",
  size: "渲染尺寸",
  position: "元素坐标",
  required: "必填",
  disabled: "禁用",
  readOnly: "只读",
  limits: "长度 / 数值限制",
  file: "图片文件名",
  native: "图片原始尺寸",
};
export type ElementKind = keyof typeof elements;
export type GodOptions = Record<ElementKind | keyof typeof attributes, boolean>;
export const defaults: GodOptions = {
  input: true,
  textarea: true,
  editable: true,
  image: true,
  select: false,
  button: false,
  choice: false,
  link: false,
  type: true,
  id: true,
  name: true,
  classes: false,
  size: true,
  position: true,
  required: true,
  disabled: true,
  readOnly: true,
  limits: true,
  file: true,
  native: true,
};
