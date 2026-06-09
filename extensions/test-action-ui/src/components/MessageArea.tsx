import { useState } from 'preact/hooks';

interface MessageAreaProps {
  value?: string;
  onChange?: (val: string) => void;
  onSend?: (msg: string) => void;
  disableSend?: boolean;
}

export default function MessageArea({
  value,
  onChange,
  onSend,
  disableSend,
}: MessageAreaProps) {
  const [internalMsg, setInternalMsg] = useState('');

  const message = value !== undefined ? value : internalMsg;

  return (
    <s-stack>
      <s-text-area
        value={message}
        label="Write a Message"
        required
        maxLength={250}
        placeholder="Type a message."
        onChange={(e: any) => {
          const val = e.target.value;

          if (onChange) onChange(val);
          else setInternalMsg(val);
        }}
      />

      {!disableSend && (
        <s-stack
          direction="inline"
          justifyContent="end"
          columnGap="small"
          paddingBlockStart="base"
        >
          {/* <s-stack> */}
          <s-button
            variant="primary"
            onClick={() => {
              if (!message) return;
              onSend?.(message);
              setInternalMsg('');
            }}
          >
            Send
          </s-button>
          {/* </s-stack> */}
        </s-stack>
      )}
    </s-stack>
  );
}
