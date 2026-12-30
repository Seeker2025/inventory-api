import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { text } from "node:stream/consumers";
import type { ReadStream } from "node:tty";

/** Asks for a new password twice in a terminal. Otherwise reads it from the input as it is. */
export async function readNewPassword(
  input: ReadStream,
  output: NodeJS.WritableStream,
): Promise<string> {
  if (input.isTTY) return promptForNewPassword(input, output);
  return (await text(input)).replace(/\r?\n$/, "");
}

async function promptForNewPassword(
  input: ReadStream,
  output: NodeJS.WritableStream,
): Promise<string> {
  // Readline echoes what is typed to its output, so it gets one that discards everything.
  const discard = new Writable({ write: (_chunk, _encoding, done) => done() });
  const readline = createInterface({ input, output: discard, terminal: true, historySize: 0 });
  // Ctrl+C and Ctrl+D close the interface, which would otherwise leave the question unanswered.
  const cancelled = new Promise<never>((_resolve, reject) => {
    readline.once("close", () => reject(new Error("Cancelled")));
  });

  async function ask(prompt: string): Promise<string> {
    output.write(prompt);
    try {
      return await Promise.race([readline.question(""), cancelled]);
    } finally {
      output.write("\n");
    }
  }

  try {
    const password = await ask("Password: ");
    if ((await ask("Repeat the password: ")) !== password) {
      throw new Error("The passwords don't match");
    }
    return password;
  } finally {
    readline.close();
  }
}
