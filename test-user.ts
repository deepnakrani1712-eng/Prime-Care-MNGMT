import { storage } from "./server/storage.ts";
import { hash } from "bcrypt";

async function run() {
  try {
    const passwordHash = await hash("test1234", 10);
    const user = await storage.createUser({
      username: "testuser",
      role: "marketing",
      passwordHash,
      password: "testuser"
    } as any);
    console.log("Success", user);
  } catch(e) {
    console.error("Error", e);
  }
  process.exit(0);
}
run();
