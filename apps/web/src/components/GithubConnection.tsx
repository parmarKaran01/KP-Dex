const GithubConnection = () => {
  const KP_DEX_APP_URL = "https://github.com/apps/kp-dex/installations/new";

  const onClickHandler = async () => {
    window.open(KP_DEX_APP_URL, "blank");
  };
  return (
    <div>
      <button onClick={onClickHandler}>Authorize Github</button>
    </div>
  );
};

export default GithubConnection;
