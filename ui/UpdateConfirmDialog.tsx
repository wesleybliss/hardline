import { Text, View } from "nsh";
import { Dialog } from "nsh/base";
import type { ThemeColors } from "./theme";

export function UpdateConfirmDialog(props: {
  open: () => boolean;
  version: () => string;
  colors: () => ThemeColors;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const colors = props.colors;

  return (
    <Dialog
      open={props.open()}
      closeOnEscape
      closeOnBackdropPress
      onOpenChange={({ open }) => {
        if (!open) props.onCancel();
      }}
      backdropClass="bg-black/40"
      class="w-[400px] max-w-[92%] rounded-2xl border p-5 shadow-2xl"
      style={{
        backgroundColor: colors().surface,
        borderColor: colors().border,
      }}
      testID="update-confirm-dialog"
      accessibilityLabel="Confirm app update"
    >
      <Text class="text-[16px] font-bold leading-6" style={{ color: colors().text }}>
        Install Hardline v{props.version()}?
      </Text>
      <Text
        class="mt-2 text-[13px] leading-5"
        style={{ color: colors().muted }}
      >
        Hardline will download the update, install it, and restart. Unsaved
        drafts in the composer may be lost.
      </Text>

      <View class="mt-5 flex-row justify-end gap-2">
        <View
          role="button"
          accessibilityLabel="Cancel update"
          onPress={props.onCancel}
          class="rounded-xl border px-3.5 py-2 hover:bg-black/5"
          style={{ borderColor: colors().border }}
          testID="update-confirm-cancel"
        >
          <Text class="text-[13px] font-medium leading-5" style={{ color: colors().text }}>
            Cancel
          </Text>
        </View>
        <View
          role="button"
          accessibilityLabel={`Install Hardline v${props.version()}`}
          onPress={props.onConfirm}
          class="rounded-xl px-3.5 py-2"
          style={{ backgroundColor: colors().primary }}
          testID="update-confirm-install"
        >
          <Text
            class="text-[13px] font-semibold leading-5"
            style={{ color: colors().onPrimary }}
          >
            Download & install
          </Text>
        </View>
      </View>
    </Dialog>
  );
}
