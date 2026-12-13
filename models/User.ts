import { Schema, model, models } from "mongoose";

const UserSchema = new Schema(
  { uid: { type: String, required: true, unique: true, index: true }, email: String, name: String, photoURL: String },
  { timestamps: true }
);
export default models.User || model("User", UserSchema);
