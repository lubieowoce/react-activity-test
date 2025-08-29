import { Client } from "./client";

export default function Home() {
  return (
    <main>
      <div>
        <Client variant="instant" />
      </div>
      <div>
        <Client variant="blocking" />
      </div>
    </main>
  );
}
