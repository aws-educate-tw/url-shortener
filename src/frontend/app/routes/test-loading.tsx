import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export async function clientLoader() {
  // Simulate a 2-second delay
  await new Promise((resolve) => setTimeout(resolve, 2000));
  return null;
}

export default function TestLoading() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-2xl font-bold">Loading Test Page</h1>
      <p>If you saw the progress bar, it works!</p>
      <Button asChild>
        <Link to="/">Go Back Home</Link>
      </Button>
    </div>
  );
}
