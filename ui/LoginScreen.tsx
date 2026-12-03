import { signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import { Icon } from "./Icons";
import type { ThemeColors } from "./theme";

type AuthMode = "password" | "token";

export function LoginScreen(props: {
  colors: () => ThemeColors;
  dark: () => boolean;
  onToggleDark: () => void;
  onLoginPassword: (
    homeserver: string,
    username: string,
    password: string,
  ) => Promise<void>;
  onLoginToken: (homeserver: string, token: string) => Promise<void>;
  onEnterDemo: () => void;
}) {
  const colors = props.colors;
  const mode = signal<AuthMode>("password");
  const homeserver = signal("matrix.org");
  const username = signal("");
  const password = signal("");
  const token = signal("");
  const busy = signal(false);
  const error = signal<string | null>(null);

  const submit = async () => {
    if (busy()) return;
    const hs = homeserver().trim();
    if (!hs) {
      error.set("Enter a homeserver (e.g. matrix.org)");
      return;
    }
    busy.set(true);
    error.set(null);
    try {
      if (mode() === "password") {
        if (!username().trim() || !password()) {
          error.set("Enter your username and password");
          busy.set(false);
          return;
        }
        await props.onLoginPassword(hs, username().trim(), password());
      } else {
        if (!token().trim()) {
          error.set("Paste your Matrix access token");
          busy.set(false);
          return;
        }
        await props.onLoginToken(hs, token().trim());
      }
    } catch (err) {
      error.set(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      busy.set(false);
    }
  };

  return (
    <View
      class="flex-1 items-center justify-center p-6"
      style={{ backgroundColor: colors().sidebar }}
      testID="login-screen"
    >
      <View
        class="w-[410px] max-w-full gap-5 rounded-2xl border p-7 shadow-sm"
        style={{
          backgroundColor: colors().surface,
          borderColor: colors().border,
        }}
      >
        <View class="flex-row items-center justify-between">
          <View class="flex-row items-center gap-3">
            <View
              class="size-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: colors().primary }}
            >
              <Icon name="chat" size={19} color={() => colors().onPrimary} />
            </View>
            <View>
              <Text
                class="text-[18px] font-bold leading-7 tracking-tight"
                style={{ color: colors().text }}
              >
                Hardline
              </Text>
              <Text class="text-[12px] leading-[18px]" style={{ color: colors().muted }}>
                Minimal Matrix client
              </Text>
            </View>
          </View>
          <View
            role="button"
            tooltip="Toggle theme"
            onPress={props.onToggleDark}
            class="size-8 items-center justify-center rounded-lg hover:bg-black/5"
          >
            <Icon
              name={props.dark() ? "sun" : "moon"}
              size={16}
              color={() => colors().muted}
            />
          </View>
        </View>

        {/* Auth mode toggle */}
        <View
          class="flex-row gap-1 rounded-full p-0.5"
          style={{ backgroundColor: colors().subtle }}
        >
          <View
            role="button"
            onPress={() => {
              mode.set("password");
              error.set(null);
            }}
            class="flex-1 items-center rounded-full py-1.5"
            style={{
              backgroundColor:
                mode() === "password" ? colors().primary : "transparent",
            }}
            testID="login-mode-password"
          >
            <Text
              class="text-[12.5px] font-medium leading-[19px]"
              style={{
                color: mode() === "password" ? colors().onPrimary : colors().text,
              }}
            >
              Password
            </Text>
          </View>
          <View
            role="button"
            onPress={() => {
              mode.set("token");
              error.set(null);
            }}
            class="flex-1 items-center rounded-full py-1.5"
            style={{
              backgroundColor:
                mode() === "token" ? colors().primary : "transparent",
            }}
            testID="login-mode-token"
          >
            <Text
              class="text-[12.5px] font-medium leading-[19px]"
              style={{
                color: mode() === "token" ? colors().onPrimary : colors().text,
              }}
            >
              Access Token
            </Text>
          </View>
        </View>

        <View class="gap-3">
          <View class="gap-1">
            <Text class="text-[12px] font-medium leading-[18px]" style={{ color: colors().muted }}>
              Homeserver
            </Text>
            <Input
              value={homeserver()}
              onChange={({ value }) => homeserver.set(value)}
              placeholder="matrix.org"
              class="rounded-xl border px-3 py-2 text-[14px] leading-[21px]"
              style={{
                backgroundColor: colors().sidebar,
                borderColor: colors().border,
                color: colors().text,
              }}
              testID="login-homeserver"
            />
          </View>

          {mode() === "password" ? (
            <>
              <View class="gap-1">
                <Text
                  class="text-[12px] font-medium leading-[18px]"
                  style={{ color: colors().muted }}
                >
                  Username or Matrix ID
                </Text>
                <Input
                  autoFocus
                  value={username()}
                  onChange={({ value }) => username.set(value)}
                  placeholder="@alice:matrix.org"
                  class="rounded-xl border px-3 py-2 text-[14px] leading-[21px]"
                  style={{
                    backgroundColor: colors().sidebar,
                    borderColor: colors().border,
                    color: colors().text,
                  }}
                  testID="login-username"
                />
              </View>
              <View class="gap-1">
                <Text
                  class="text-[12px] font-medium leading-[18px]"
                  style={{ color: colors().muted }}
                >
                  Password
                </Text>
                <Input
                  masked
                  value={password()}
                  onChange={({ value }) => password.set(value)}
                  onSubmit={() => void submit()}
                  placeholder="••••••••"
                  class="rounded-xl border px-3 py-2 text-[14px] leading-[21px]"
                  style={{
                    backgroundColor: colors().sidebar,
                    borderColor: colors().border,
                    color: colors().text,
                  }}
                  testID="login-password"
                />
              </View>
            </>
          ) : (
            <View class="gap-1">
              <Text
                class="text-[12px] font-medium leading-[18px]"
                style={{ color: colors().muted }}
              >
                Access token (for SSO / OIDC accounts)
              </Text>
              <Input
                autoFocus
                masked
                value={token()}
                onChange={({ value }) => token.set(value)}
                onSubmit={() => void submit()}
                placeholder="syt_..."
                class="rounded-xl border px-3 py-2 font-mono text-[13px] leading-5"
                style={{
                  backgroundColor: colors().sidebar,
                  borderColor: colors().border,
                  color: colors().text,
                }}
                testID="login-token"
              />
            </View>
          )}
        </View>

        {error() ? (
          <View
            class="rounded-xl border px-3 py-2"
            style={{ borderColor: colors().danger }}
          >
            <Text class="text-[12.5px] leading-[19px]" style={{ color: colors().danger }}>
              {error()!}
            </Text>
          </View>
        ) : null}

        <View class="gap-2.5">
          <View
            role="button"
            onPress={() => void submit()}
            class="items-center justify-center rounded-xl py-2.5"
            style={{ backgroundColor: colors().primary }}
            testID="login-submit"
          >
            <Text
              class="text-[14px] font-semibold leading-[21px]"
              style={{ color: colors().onPrimary }}
            >
              {busy() ? "Signing in…" : "Sign in"}
            </Text>
          </View>

          <View
            role="button"
            onPress={props.onEnterDemo}
            class="items-center justify-center rounded-xl border py-2 hover:bg-black/5"
            style={{ borderColor: colors().border }}
            testID="login-demo-btn"
          >
            <Text
              class="text-[13px] font-medium leading-5"
              style={{ color: colors().muted }}
            >
              Preview demo workspace
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
