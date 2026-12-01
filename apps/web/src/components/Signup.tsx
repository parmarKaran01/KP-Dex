import { useState, type ChangeEvent } from "react";
import { authClient } from "../libs/auth-client";
import { Link, useNavigate } from "react-router-dom";

type User = {
  userName: string;
  email: string;
  password: string;
};

const SignUp = () => {
  const navigate = useNavigate();
  const [userDetails, setUserDetails] = useState<User>({
    userName: "",
    email: "",
    password: "",
  });

  const onChange = (
    event: ChangeEvent<HTMLInputElement, HTMLInputElement>,
    type: "userName" | "email" | "password",
  ) => {
    const value = event.target.value;
    setUserDetails((oldUser) => {
      const userDetails = {
        ...oldUser,
        [type]: value,
      };
      return userDetails;
    });
  };

  const onSubmit = async () => {
    console.log("Submit", userDetails);
    const { data } = await authClient.signUp.email(
      {
        email: userDetails.email, // user email address
        password: userDetails.password, // user password -> min 8 characters by default
        name: userDetails.userName, // user display name
        callbackURL: "/dashboard", // A URL to redirect to after the user verifies their email (optional)
      },
      {
        onSuccess: () => {
          //redirect to the dashboard or sign in page
          navigate("/dashboard");
        },
        onError: (ctx) => {
          // display the error message
          alert(ctx.error.message);
        },
      },
    );

    console.log("data", data);
  };
  return (
    <div className="auth-page">
      <div className="auth-card">
        <span className="brand">
          <span className="brand-mark">❯_</span>
          cloud<span className="brand-dot">.</span>agent
        </span>

        <div className="auth-head">
          <h1>Create your account</h1>
          <p className="auth-sub">Start shipping with your cloud agent.</p>
        </div>

        <div className="form">
          <div className="field">
            <label className="label" htmlFor="signup-username">
              Username
            </label>
            <input
              className="input"
              id="signup-username"
              name="userName"
              type="text"
              placeholder="ada.lovelace"
              autoComplete="username"
              onChange={(e) => onChange(e, "userName")}
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="signup-email">
              Email
            </label>
            <input
              className="input"
              id="signup-email"
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              onChange={(e) => onChange(e, "email")}
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="signup-password">
              Password
            </label>
            <input
              className="input"
              id="signup-password"
              name="password"
              type="password"
              placeholder="Min. 8 characters"
              autoComplete="new-password"
              onChange={(e) => onChange(e, "password")}
            />
          </div>

          <button className="btn btn-primary btn-block" onClick={onSubmit}>
            Create account
          </button>
        </div>

        <p className="auth-foot">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
};

export default SignUp;
