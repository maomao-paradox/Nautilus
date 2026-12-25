import { useState } from "react";
import "./login-dialog.scss";

// 登录弹窗组件
function LoginModal({ onLogin }) {
  // 使用受控输入管理用户名和密码
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(true);
  const [loginMessage, setLoginMessage] = useState("");

  // 打开弹窗
  const openModal = () => {
    setIsModalOpen(true);
    // 打开时清空之前的消息
    setLoginMessage("");
  };

  // 关闭弹窗
  const closeModal = () => {
    setIsModalOpen(false);
  };

  // 处理表单提交
  const handleSubmit = (e) => {
    e.preventDefault();
    // 简单校验：用户名和密码不能为空
    if (!username.trim() || !password.trim()) {
      alert("请输入用户名和密码");
      return;
    }
    // 调用父组件传递的登录回调
    onLogin({ username, password });
    // 清空表单（可选）
    setUsername("");
    setPassword("");
    // 关闭弹窗
    closeModal();
  };

  // 如果弹窗未打开，不渲染任何内容
  if (!isModalOpen) return null;

  return (
    <div className="modal-overlay" onClick={closeModal}>
      {/* 阻止点击弹窗内部时关闭（事件冒泡） */}
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>登录</h2>
          {/* 关闭按钮：右上角 × */}
          <button
            className="close-button"
            onClick={closeModal}
            aria-label="关闭"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label htmlFor="username">用户名</label>
            <input
              id="username"
              type="text"
              placeholder="请输入用户名"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
            />
          </div>

          <div className="input-group">
            <label htmlFor="password">密码</label>
            <input
              id="password"
              type="password"
              placeholder="请输入密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div className="actions">
            {/* 关闭按钮（底部） */}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={closeModal}
            >
              关闭
            </button>
            {/* 登录按钮 */}
            <button type="submit" className="btn btn-primary">
              登录
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


export default LoginModal;

// 渲染 App 到 #root
// const root = ReactDOM.createRoot(document.getElementById("root"));
// root.render(<App />);
