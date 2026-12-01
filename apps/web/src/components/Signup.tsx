import { useState, type ChangeEvent } from "react";
import { authClient } from "../libs/auth-client";
import { useNavigate } from "react-router-dom";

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
    <div>
      <input
        name="userName"
        type="text"
        onChange={(e) => onChange(e, "userName")}
      />
      <input name="email" type="email" onChange={(e) => onChange(e, "email")} />
      <input
        name="password"
        type="password"
        onChange={(e) => onChange(e, "password")}
      />

      <button onClick={onSubmit}>SignUp</button>
    </div>
  );
};

export default SignUp;
