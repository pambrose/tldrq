import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLoopbackPort } from "@/lib/utils/redirects";

test("only a plain port number is accepted", () => {
  for (const ok of ["1", "80", "51234", "65535"]) assert.equal(parseLoopbackPort(ok), Number(ok));
  for (const bad of [
    null, "", "0", "65536", "-1", "+80", "8e3", "0x50", " 80", "80 ", "80\n", "80.5",
    "80@other.example", "80@3232235777", "80/x", "80#", "80?a", "８０",
  ]) {
    assert.equal(parseLoopbackPort(bad), null, JSON.stringify(bad));
  }
});
