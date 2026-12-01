import { authClient } from "../libs/auth-client";

const Dashboard =() => {
  const { data: session, isPending } =
    authClient.useSession();

  if (isPending) {
    return <p>Loading...</p>;
  }

  if (!session) {
    return <p>Please sign in</p>;
  }

  return (
    <div>
      <h1>Welcome {session.user.name}</h1>
      <p>{session.user.email}</p>
    </div>
  );
}

export default Dashboard