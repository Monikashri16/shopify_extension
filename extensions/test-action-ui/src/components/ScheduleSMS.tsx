import { useState, useMemo, useEffect } from 'preact/hooks';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { Timezones } from './Timezones';
import MessageArea from './MessageArea'

declare global {
  interface Intl {
    supportedValuesOf?: (key: string) => string[];
  }
}

interface ScheduleSMSProps {
  defaultToContact?: string;
  fromNumbers: { label: string; value: string }[];
  defaultFromNumber?: string;
  orderId?: string;
  contactEmail?: string;
  portalId?: string;
  messages: any[];
  onAddMessage?: (message: any) => void;
  onRefresh?: () => void;
}

type TimezoneOption = {
  value: string;
  label: string;
};

// const API_URL = 'http://localhost:4001/api/v1';
const API_URL = 'https://dev-api.zuperapps.com/api/v1';

// const normalizePhone = (value: string) => {
//   const digits = String(value || '').replace(/\D/g, '');
//   return digits ? `+${digits}` : '';
// };
const normalizePhone = (value: string) => {
  if (!value) return '';

  const trimmed = value.trim();

  // Allow valid international numbers only
  if (/^\+\d{8,15}$/.test(trimmed)) {
    return trimmed;
  }

  // Extract digits
  const digits = trimmed.replace(/\D/g, '');

  // Reject short/invalid numbers (prevents +260304)
  if (digits.length < 10) {
    return '';
  }

  return `+${digits}`;
};

export default function ScheduleSMS({
  defaultToContact,
  fromNumbers,
  defaultFromNumber,
  orderId,
  contactEmail,
  portalId,
  messages,
  onAddMessage,
  onRefresh,
}: ScheduleSMSProps) {
  const [scheduleSMS, setScheduleSMS] = useState(false);
  const [fromNumber, setFromNumber] = useState('');
  const [toNumber, setToNumber] = useState('');
  const [page, setPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const startIndex = (page - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [dateError, setDateError] = useState('');
  const [timeError, setTimeError] = useState('');
  const [typedMessage, setTypedMessage] = useState('');

  useEffect(() => {
    if (defaultToContact) {
      setToNumber(String(defaultToContact));
    }
  }, [defaultToContact]);

  useEffect(() => {
    if (defaultFromNumber) {
      setFromNumber(defaultFromNumber);
      return;
    }

    if (!fromNumber && fromNumbers.length > 0) {
      setFromNumber(fromNumbers[0].value);
    }
  }, [defaultFromNumber, fromNumbers, fromNumber]);

  // Helper function to truncate message to 4 words
  const truncateMessage = (message: string, wordLimit = 4) => {
    const words = message.split(' ');
    if (words.length > wordLimit) {
      return words.slice(0, wordLimit).join(' ') + '...';
    }
    return message;
  };

  const scheduledMessages = useMemo(() => {
    return (messages || []).filter((msg) => {
      return (
        msg.status === 'scheduled' &&
        msg.schedule && // must have schedule object
        msg.schedule.time // must have schedule time
      );
    });
  }, [messages]);

  // Calculate pagination
  const totalPages = Math.max(
    1,
    Math.ceil(scheduledMessages.length / itemsPerPage),
  );
  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [totalPages]);

  const paginatedLogs = useMemo(() => {
    return scheduledMessages.slice(startIndex, endIndex);
  }, [scheduledMessages, startIndex, endIndex]);

  const timezones: TimezoneOption[] = useMemo(() => {
    return Timezones.map((tz) => ({
      value: tz.zone,
      label: tz.time_zone_string,
    }));
  }, []);

  // Get current date/time in selected timezone
  function getNow(tz: string) {
    const now = new Date();

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const map: any = {};
    parts.forEach((p) => (map[p.type] = p.value));

    return {
      date: `${map.year}-${map.month}-${map.day}`,
      hour: Number(map.hour),
      minute: Number(map.minute),
    };
  }

  const now = useMemo(() => getNow(timezone), [timezone]);

  // Time options
  const timeOptions = useMemo(() => {
    if (!date) return [];

    const options: string[] = [];

    for (let h = 0; h < 24; h++) {
      for (let m = 0; m < 60; m++) {
        if (
          date > now.date ||
          (date === now.date &&
            (h > now.hour || (h === now.hour && m > now.minute)))
        ) {
          options.push(
            `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
          );
        }
      }
    }

    return options;
  }, [date, timezone]);

  const formatDisplayNumber = (value: string) => {
    if (!value) return '';

    const trimmed = value.trim();

    // If contains letters → MessageBird sender ID → show as-is
    if (/[a-zA-Z]/.test(trimmed)) {
      return trimmed;
    }

    // Normalize only real numbers
    let cleaned = trimmed.replace(/[^\d+]/g, '');
    cleaned = cleaned.replace(/(?!^)\+/g, '');

    if (cleaned.startsWith('+')) return cleaned;

    if (cleaned.length === 10) return `+91${cleaned}`;

    if (cleaned.length >= 10) return `+${cleaned}`;

    return trimmed; // fallback
  };

  const scheduleASms = async () => {
    const localDateTime = `${date}T${time}:00`;
    const zonedDate = fromZonedTime(localDateTime, timezone);
    const nowUTC = new Date();

    if (zonedDate <= nowUTC) {
      setTimeError('Selected time must be in the future');
      return;
    }

    const normalizedFrom = normalizePhone(fromNumber);
    const normalizedTo = normalizePhone(toNumber);
    const scheduledTime = zonedDate.toISOString();

    const schedulePayload = {
      origin: {
        portalId: portalId || '',
        objectId: orderId || '',
        objectType: 'ORDER',
        email: contactEmail || '',
        isTimeLine: false,
        schedule: {
          time: scheduledTime,
          timezone,
        },
        from: normalizedFrom,
      },
      fields: {
        'Phone Number': normalizedTo,
        Message: typedMessage,
      },
    };

    try {
      const response = await fetch(`${API_URL}/shopify/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schedulePayload),
      });

      if (!response.ok) throw new Error();

      await onRefresh?.();
      setScheduleSMS(false);
      setTypedMessage('');
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <s-query-container>
      {scheduleSMS && (
        <s-stack direction="block" paddingBlockEnd="small" rowGap="small">
          <s-button icon="arrow-left" onClick={() => setScheduleSMS(false)} />

          {/* Input field */}
          <s-grid gridTemplateColumns="5fr 5fr" columnGap="small">
            <s-grid-item>
              <s-select
                value={fromNumber}
                required
                label="From Number"
                onChange={(e: any) => {
                  setFromNumber(String(e.target.value));
                }}
                placeholder="Select a phone number"
              >
                {fromNumbers.length > 0 ? (
                  fromNumbers.map((num) => (
                    <s-option key={num.value} value={String(num.value)}>
                      {String(num.label)}
                    </s-option>
                  ))
                ) : (
                  <s-option value="" disabled>
                    No from numbers available
                  </s-option>
                )}
              </s-select>
            </s-grid-item>
            <s-grid-item>
              <s-select
                value={toNumber}
                label="Contact"
                required
                onChange={(e: any) => {
                  setToNumber(String(e.target.value).replace(/^\+/, ''));
                }}
                placeholder="Choose To Contact"
              >
                {defaultToContact ? (
                  <s-option value={defaultToContact}>
                    {defaultToContact}
                  </s-option>
                ) : (
                  <s-option>1</s-option>
                )}
              </s-select>
            </s-grid-item>
          </s-grid>

          {/* TIMEZONE */}
          <s-stack>
            <s-select
              label="Timezone"
              value={timezone}
              onChange={(e: any) => {
                setTimezone(e.target.value);
                setDate('');
                setTime('');
              }}
            >
              {timezones.map((tz) => (
                <s-option key={tz.value} value={tz.value}>
                  {tz.label}
                </s-option>
              ))}
            </s-select>
          </s-stack>

          {/* DATE */}
          <s-grid gridTemplateColumns="5fr 5fr" columnGap="small">
            <s-grid-item>
              <s-date-field
                label="Select Date"
                required
                value={date}
                error={dateError}
                onChange={(e: any) => {
                  const selected = e.target.value;

                  if (selected < now.date) {
                    setDateError('Please select today or a future date');
                    setDate(''); // clear invalid date
                    setTime('');
                    return;
                  }

                  setDateError('');
                  setDate(selected);
                  setTime('');
                }}
              />
            </s-grid-item>

            {/* TIME */}

            <s-grid-item>
              <s-select
                value={time}
                required
                label="Select Time"
                placeholder="Time(HH:MM)"
                onChange={(e: any) => {
                  setTime(e.target.value);
                  setTimeError('');
                }}
                error={timeError}
              >
                {timeOptions.map((t) => (
                  <s-option value={t}>{t}</s-option>
                ))}
              </s-select>
            </s-grid-item>
          </s-grid>

          {/* TEXT AREA */}
          <s-stack>
            {/* <s-text-area
              value={typedMessage}
              label="Write a Message"
              required
              maxLength={250}
              placeholder="Type a message."
              onChange={(e: any) => {
                setTypedMessage(e.target.value);
                if (typeof window !== 'undefined') {
                  (window as any).isTyping = true;
                }
              }}
              onBlur={() => {
                if (typeof window !== 'undefined') {
                  (window as any).isTyping = false;
                }
              }}
            /> */}
            <MessageArea
              value={typedMessage}
              onChange={(val) => setTypedMessage(val)}
              disableSend={true}
            />
          </s-stack>

          <s-stack direction="inline" justifyContent="end" columnGap="small">
            <s-stack>
              <s-button
                variant="primary"
                disabled={
                  !date ||
                  !time ||
                  !!dateError ||
                  !typedMessage ||
                  !fromNumber ||
                  !toNumber
                }
                onClick={scheduleASms}
              >
                Schedule
              </s-button>
            </s-stack>
          </s-stack>
        </s-stack>
      )}

      {!scheduleSMS && (
        <s-stack direction="block">
          <s-stack direction="inline" justifyContent="end" columnGap="small">
            <s-stack>
              <s-button variant="primary" onClick={() => setScheduleSMS(true)}>
                Create Schedule
              </s-button>
            </s-stack>
            <s-stack paddingInlineEnd="small">
              <s-button
                variant="primary"
                onClick={() => {
                  onRefresh?.();
                }}
              >
                Refresh
              </s-button>
            </s-stack>
          </s-stack>

          {/* Table */}
          {scheduledMessages?.length > 0 && (
            <s-box>
              <s-table>
                <s-table-header-row>
                  <s-table-header>
                    <s-paragraph tone="info">SI</s-paragraph>
                  </s-table-header>
                  <s-table-header format="numeric">
                    <s-paragraph tone="info">From</s-paragraph>
                  </s-table-header>
                  <s-table-header format="numeric">
                    <s-paragraph tone="info">To</s-paragraph>
                  </s-table-header>
                  <s-table-header>
                    <s-paragraph tone="info">Message</s-paragraph>
                  </s-table-header>
                  <s-table-header>
                    <s-paragraph tone="info">Scheduled Date</s-paragraph>
                  </s-table-header>
                  <s-table-header>
                    <s-paragraph tone="info">Created Date</s-paragraph>
                  </s-table-header>
                  <s-table-header>
                    <s-paragraph tone="info">Action</s-paragraph>
                  </s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {paginatedLogs.map((log, index) => (
                    <s-table-row key={log.id || index}>
                      <s-table-cell>{startIndex + index + 1}</s-table-cell>
                      <s-table-cell>
                        {formatDisplayNumber(log.from_phone_number) ||
                          formatDisplayNumber(log.from)}
                      </s-table-cell>
                      <s-table-cell>
                        {formatDisplayNumber(log.to_phone_number) ||
                          formatDisplayNumber(log.sent)}
                      </s-table-cell>
                      <s-table-cell>
                        {truncateMessage(log.message || '')}
                      </s-table-cell>
                      <s-table-cell>
                        {(() => {
                          const raw = log.schedule?.time;

                          if (!raw) return '-';

                          const formatted = formatInTimeZone(
                            new Date(raw),
                            log.schedule?.timezone || timezone,
                            'dd/MM/yyyy, hh:mm aa',
                          );

                          return formatted.toLowerCase();
                        })()}
                      </s-table-cell>
                      <s-table-cell>
                        {(() => {
                          const raw = log.created_at || log.createdAt;

                          if (!raw) return '-';

                          const formatted = formatInTimeZone(
                            new Date(raw),
                            log.schedule?.timezone || timezone,
                            'dd/MM/yyyy, hh:mm aa',
                          );

                          return formatted.toLowerCase();
                        })()}
                      </s-table-cell>
                      <s-table-cell>
                        <s-button
                          onClick={async () => {
                            try {
                              const res = await fetch(
                                `${API_URL}/shopify/schedule/cancel`,
                                {
                                  method: 'POST',
                                  headers: {
                                    'Content-Type': 'application/json',
                                  },
                                  body: JSON.stringify({
                                    messageId: log.id,
                                  }),
                                },
                              );

                              if (!res.ok) {
                                const errorText = await res.text();
                                throw new Error(
                                  `Cancel failed: ${res.status} ${errorText}`,
                                );
                              }
                              onRefresh?.();
                            } catch (err) {
                              console.error('Cancel failed:', err);
                            }
                          }}
                        >
                          Cancel
                        </s-button>
                      </s-table-cell>
                    </s-table-row>
                  ))}
                </s-table-body>
              </s-table>
            </s-box>
          )}

          {scheduledMessages?.length === 0 && (
            <s-stack paddingBlock="base">
              <s-stack alignItems="center">
                <s-text tone="info">No Scheduled SMS yet</s-text>
              </s-stack>
              <s-stack alignItems="center">
                <s-text>
                  Schedule a SMS to automatically send messages later.
                </s-text>
              </s-stack>
            </s-stack>
          )}

          {/* Pagination Controls */}
          {scheduledMessages?.length > 0 && (
            <s-stack
              direction="inline"
              justifyContent="space-between"
              alignItems="center"
              padding="small"
            >
              {/* Left side: page size selector */}
              <s-stack direction="inline" alignItems="center" gap="small">
                <s-select
                  value={String(itemsPerPage)}
                  onChange={(e: any) => {
                    setItemsPerPage(Number(e.target.value));
                    setPage(1); // reset to first page
                  }}
                >
                  <s-option value="10">10</s-option>
                  <s-option value="25">25</s-option>
                  <s-option value="50">50</s-option>
                </s-select>
              </s-stack>

              {/* Right side: full pagination controls */}
              <s-stack direction="inline" alignItems="center" gap="small">
                <s-button disabled={page === 1} onClick={() => setPage(1)}>
                  First
                </s-button>

                <s-button
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Prev
                </s-button>

                <s-text>{page}</s-text>

                <s-button
                  disabled={page === totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </s-button>

                <s-button
                  disabled={page === totalPages}
                  onClick={() => setPage(totalPages)}
                >
                  Last
                </s-button>
              </s-stack>
            </s-stack>
          )}
        </s-stack>
      )}
    </s-query-container>
  );
}
