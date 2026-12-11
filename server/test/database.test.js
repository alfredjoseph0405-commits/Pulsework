import { expect, test } from "@jest/globals";
import { getAtlasConnectionString } from "../database.js";

test("database connections require a MongoDB Atlas host", () => {
  const uri = "mongodb+srv://user:pass@cluster0.example.mongodb.net/pulseworks_ai";
  expect(getAtlasConnectionString(uri)).toBe(uri);

  expect(() => getAtlasConnectionString("")).toThrow(/MONGODB_URI must be set/);
  expect(() =>
    getAtlasConnectionString("mongodb://127.0.0.1:27017/pulseworks_ai"),
  ).toThrow(/Atlas host/);
  expect(() =>
    getAtlasConnectionString("mongodb+srv://user:pass@localhost/pulseworks_ai"),
  ).toThrow(/Atlas host/);
});
