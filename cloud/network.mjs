// Use the same HTTPS proxy settings as the Convex CLI on managed networks.
import { EnvHttpProxyAgent, setGlobalDispatcher } from 'undici'
export function enableProxy() {
  if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY)
    setGlobalDispatcher(new EnvHttpProxyAgent())
}
