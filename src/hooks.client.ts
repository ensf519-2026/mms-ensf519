import "string.prototype.replaceall/auto";

import { installStaticApi } from "$lib/static-api";

// The deployed site is static: the handful of endpoints the UI still calls are
// answered in the browser from the build-time snapshot.
installStaticApi();
