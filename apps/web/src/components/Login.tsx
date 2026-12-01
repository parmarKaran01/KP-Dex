import { useState } from "react";
import { authClient } from "../libs/auth-client";
import { Link, useNavigate } from "react-router-dom";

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
    <div className="auth-page">
      <div className="auth-card">
        <span className="brand">
          <span className="brand-mark">❯_</span>
          cloud<span className="brand-dot">.</span>agent
        </span>

        <div className="auth-head">
          <h1>Welcome back</h1>
          <p className="auth-sub">Sign in to continue to your agent.</p>
        </div>

        <div className="form">
          <div className="field">
            <label className="label" htmlFor="login-email">
              Email
            </label>
            <input
              className="input"
              id="login-email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              onChange={(e) => {
                setUserDetails((oldUser) => {
                  return {
                    ...oldUser,
                    email: e.target.value,
                  };
                });
              }}
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="login-password">
              Password
            </label>
            <input
              className="input"
              id="login-password"
              type="password"
              placeholder="Please enter your password"
              autoComplete="current-password"
              onChange={(e) => {
                setUserDetails((oldUser) => {
                  return {
                    ...oldUser,
                    password: e.target.value,
                  };
                });
              }}
            />
          </div>

          <button className="btn btn-primary btn-block" onClick={handleSubmit}>
            Sign in
          </button>
        </div>

        <p className="auth-foot">
          New here? <Link to="/signup">Create an account</Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
