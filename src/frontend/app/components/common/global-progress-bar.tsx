import { useEffect } from "react";
import { useNavigation } from "react-router-dom";
import nprogress from "nprogress";

nprogress.configure({ showSpinner: false });

export function GlobalProgressBar() {
  const navigation = useNavigation();

  useEffect(() => {
    if (navigation.state === "idle") {
      nprogress.done();
    } else {
      nprogress.start();
    }
  }, [navigation.state]);

  return null;
}
