import { Request, Response } from "express";
import User from "../modals/User";
import bcrypt from "bcryptjs";
import { generateToken } from "../utils/token";

//   Register User

export const registerUser = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { email, password, name, avatar } = req.body;
  try {
    //check if already user Exists
    let user = await User.findOne({ email });
    if (user) {
      res.status(400).json({ success: false, msg: " User Already Exists" });
      return;
    }

    // create a new user

    user = new User({
      email,
      password,
      avatar: avatar || "",
      name,
    });

    // hash the passowrd

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(password, salt);

    // save User
    await user.save();

    // gen token

    const token = generateToken(user);

    res.json({
      success: true,
      token,
    });
  } catch (error) {
    console.log("Error:", error);
    res.status(500).json({ success: false, msg: " Server Error" });
  }
};

//   Login User

export const loginUser = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;
  try {
    // find the user by email

    const user = await User.findOne({ email });
    if (!user) {
      res
        .status(400)
        .json({ success: false, msg: "Invalid Email Credentials" });
      return;
    }

    // compare Passwords
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      res
        .status(400)
        .json({ success: false, msg: "Invalid Email Credentials" });
    }

    // gen token
    const token = generateToken(user);

    res.json({
      success: true,
      token,
    });
  } catch (error) {
    console.log("Error:", error);
    res.status(500).json({ success: false, msg: " Server Error" });
  }
};
