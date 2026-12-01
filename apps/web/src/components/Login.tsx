import { useState } from "react";
import { authClient } from "../libs/auth-client";
import { useNavigate } from "react-router-dom";

type User = {
  email: string;
  password: string;
};

const Login = () => {
  const navigate = useNavigate();
  const [userDetails, setUserDetails] = useState<User>({
    email: "",
    password: "",
  });

  const handleSubmit = async () => {
    await authClient.signIn.email(
      {
        email: userDetails.email,
        password: userDetails.password,
      },
      {
        onSuccess: () => {
          navigate("/dashboard");
        },
        onError: (ctx) => {
          console.log("Something went wrong while loggin in", ctx.error);
        },
      },
    );
  };
  return (
    <div>
      <input
        type="email"
        onChange={(e) => {
          setUserDetails((oldUser) => {
            return {
              ...oldUser,
              email: e.target.value,
            };
          });
        }}
        placeholder="Please enter your email"
      />

      <input
        type="password"
        onChange={(e) => {
          setUserDetails((oldUser) => {
            return {
              ...oldUser,
              password: e.target.value,
            };
          });
        }}
        placeholder="Please enter your password"
      />

      <button onClick={handleSubmit}>Submit</button>
    </div>
  );
};

export default Login;
