import { List, mount, signal, Text, View } from "nsh";
import { RichText } from "../ui/RichText";
import { LIGHT_THEME } from "../ui/theme";

const LONG_LINE =
  "Billing or credits exhausted: Antigravity model error: RESOURCE_EXHAUSTED (code 429): Resource has been exhausted and this very long sentence should wrap cleanly inside the chat viewport without ever overflowing horizontally off screen.";

function OverflowFixture() {
  const inSize = signal({ w: 0, h: 0 });
  const outSize = signal({ w: 0, h: 0 });
  const colors = () => LIGHT_THEME;
  const rows = [{ id: "in" }, { id: "out" }];

  return (
    <View class="min-w-0 flex-1" style={{ backgroundColor: colors().background }}>
      <List
        each={rows}
        inverted
        estimatedItemSize={120}
        style={{ flex: 1, minWidth: 0 }}
        contentClass="px-6 py-4"
        keyExtractor={(r) => r.id}
      >
        {(item) =>
          item().id === "in" ? (
            <View class="relative w-full min-w-0 py-1">
              <View class="w-full min-w-0 flex-row items-start gap-2.5">
                <View class="size-[34px] shrink-0 rounded-full bg-black/10" />
                <View class="min-w-0 flex-1 items-start pr-12">
                  <View
                    class="min-w-0 max-w-full overflow-hidden rounded-2xl border px-3.5 py-2.5"
                    style={{
                      backgroundColor: colors().incomingBg,
                      borderColor: colors().incomingBorder,
                    }}
                    onLayout={(e) =>
                      inSize.set({
                        w: Math.round(e.bounds.size.width),
                        h: Math.round(e.bounds.size.height),
                      })
                    }
                  >
                    <RichText body={LONG_LINE} colors={colors} />
                  </View>
                </View>
              </View>
            </View>
          ) : (
            <View class="relative w-full min-w-0 py-1">
              <View class="w-full min-w-0 items-end pl-14">
                <View class="min-w-0 max-w-full items-end">
                  <View
                    class="min-w-0 max-w-full overflow-hidden rounded-[20px] px-4 py-2.5"
                    style={{ backgroundColor: colors().outgoingBg }}
                    onLayout={(e) =>
                      outSize.set({
                        w: Math.round(e.bounds.size.width),
                        h: Math.round(e.bounds.size.height),
                      })
                    }
                  >
                    <RichText body={LONG_LINE} inverted colors={colors} />
                  </View>
                </View>
              </View>
            </View>
          )
        }
      </List>
      <Text testID="metrics">{`in=${inSize().w}x${inSize().h} out=${outSize().w}x${outSize().h}`}</Text>
    </View>
  );
}

mount(OverflowFixture);
