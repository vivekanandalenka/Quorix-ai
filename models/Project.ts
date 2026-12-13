import { Schema, model, models } from "mongoose";

const ProjectSchema = new Schema(
  { userId: { type: String, required: true, index: true }, name: { type: String, required: true, maxlength: 80 } },
  { timestamps: true }
);
export default models.Project || model("Project", ProjectSchema);
