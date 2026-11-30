import { redirect } from "react-router-dom";
import "./App.css";

function App() {
  const KP_DEX_APP_URL =
    "https://github.com/apps/kp-dex/installations/new";

  const onClickHandler = () => {
    console.log("123")
   window.location.href = KP_DEX_APP_URL
  };
  return (
    <>
    Helloooo
      <div>
        <button onClick={onClickHandler}>Sign Up with Github</button>
      </div>
    </>
  );
}

export default App;
