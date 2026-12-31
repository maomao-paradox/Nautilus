import { FC } from "react";
import "./index.scss";

const BookLoading: FC = () => {
  return (
    <div className="book">
      <div className="inner">
        <div className="left"></div>
        <div className="middle"></div>
        <div className="right"></div>
      </div>
      <ul>
        {Array.from({ length: 19 }).map((_, i) => (
          <li key={i}></li>
        ))}
      </ul>
    </div>
  );
};

export default BookLoading;
