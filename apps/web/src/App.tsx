import "./App.css";

function App() {
  const KP_DEX_APP_URL =
    "https://github.com/apps/kp-dex/installations/new";

  const onClickHandler = async() => {
    console.log("123")
  //  window.location.href = KP_DEX_APP_URL
  const res = await fetch("http://localhost:8080/api/user", {
    method: "GET",
    credentials: 'include'
  })
  const json = res.json();
  console.log("json", json)
  };
  return (
    <>
    Helloooo
      <div>
        <button onClick={onClickHandler}>Get User Details</button>
      </div>
    </>
  );
}

export default App;
