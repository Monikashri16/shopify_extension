import { useMemo } from 'preact/hooks';

interface ViewAllMessagesProps {
  portalId?: string;
  orderId?: string;  
  toNumber?: string;
  messages: any[];
}

const normalizePhone = (value: string) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits ? `+${digits}` : '';
};

const getFromNumber = (log: any) => {
  return (
    log.from_phone_number ||
    log.from ||
    log.from_number ||
    log.origin?.from ||
    log.origin?.from_number ||
    ''
  );
};

const getToNumber = (log: any) => {
  return (
    log.to ||
    log.fields?.['Phone Number'] ||
    log.fields?.PhoneNumber ||
    log.origin?.to ||
    log.origin?.to_number ||
    ''
  );
};

const formatDateOnly = (value: any) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).split('T')[0];
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

const formatMessageTime = (value: any) => {
  if (!value) return '';
  const date = new Date(value);

  if (!Number.isNaN(date.getTime())) {
    return date
      .toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
      .toLowerCase();
  }

  return String(value);
};

// const formatTimestamp = (dateValue: any, timeValue?: any) => {
//   const dateLabel = formatDateOnly(dateValue);
//   const timeLabel = formatMessageTime(timeValue ?? dateValue);
//   return dateLabel ? `${dateLabel} ${timeLabel}` : timeLabel;
// };
const formatTimestamp = (dateValue: any, timeValue?: any) => {
  return formatMessageTime(timeValue ?? dateValue);
};

export default function ViewAllMessages({
  portalId,
  orderId,
  toNumber,
  messages,
}: ViewAllMessagesProps) {
 
  const filteredMessages = useMemo(() => {
    const allMessages = Array.isArray(messages) ? messages : [];

    //Only show non-scheduled messages
    const historyMessages = allMessages.filter(
      (msg) => msg.status !== 'scheduled',
    );

    if (!toNumber) return historyMessages;
    const normalizedFilter = normalizePhone(toNumber);
    const result = historyMessages.filter((msg) => {
    const toMatch = normalizePhone(getToNumber(msg));
    const fromMatch = normalizePhone(getFromNumber(msg));
    return toMatch === normalizedFilter || fromMatch === normalizedFilter;
    });

    return result.length > 0 ? result : historyMessages;
  }, [messages, toNumber]);

  const sortedMessages = useMemo(() => {
    return [...filteredMessages].sort((a, b) => {
      const dateA = new Date(
        a.created_at || a.timestamp || a.createdAt || 0,
      ).getTime();

      const dateB = new Date(
        b.created_at || b.timestamp || b.createdAt || 0,
      ).getTime();

      return dateB - dateA;
    });
  }, [filteredMessages]);

  return (
    <s-query-container>
      {messages?.length > 0 && (
        <s-box paddingBlockStart="large-100">
          <s-stack direction="block" gap="small">
            {sortedMessages.map((msg, index) => {
              const currentDate = formatDateOnly(
                msg.created_at || msg.timestamp || msg.createdAt,
              );

              const previousDate =
                index > 0
                  ? formatDateOnly(
                      sortedMessages[index - 1].created_at ||
                        sortedMessages[index - 1].timestamp ||
                        sortedMessages[index - 1].createdAt,
                    )
                  : null;

              const showDate = currentDate !== previousDate;

              const timestamp = formatTimestamp(
                msg.created_at || msg.timestamp || msg.createdAt,
                msg.time,
              );

              const isMe = msg.direction?.includes('outbound');

              return (
                <s-box key={msg.id || index}>
                  <s-stack direction="block" gap="small">
                    {showDate && (
                      <s-stack alignItems="center">
                        <s-box borderColor="strong" background="strong">
                          <s-badge tone="info">{currentDate}</s-badge>
                        </s-box>
                      </s-stack>
                    )}
                    <s-stack
                      direction="block"
                      alignItems={isMe ? 'end' : 'start'}
                    >
                      <s-box maxInlineSize="75%">
                        <s-stack direction="block">
                          <s-text>{msg.message || msg.text || ''}</s-text>

                          <s-stack alignItems={isMe ? 'end' : 'start'}>
                            <s-text tone="success">{timestamp}</s-text>
                          </s-stack>
                        </s-stack>
                      </s-box>
                    </s-stack>
                  </s-stack>
                </s-box>
              );
            })}
          </s-stack>
        </s-box>
      )}

      {messages?.length === 0 && (
        <s-stack alignItems='center'>
          <s-text tone="info">Nothing here yet</s-text>
          <s-text>No logs found in History.</s-text>
        </s-stack>
      )}
    </s-query-container>
  );
}