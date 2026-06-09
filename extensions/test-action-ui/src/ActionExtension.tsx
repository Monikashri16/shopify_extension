import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useEffect, useState, useRef, useMemo } from 'preact/hooks';
import AuditLogs from './AuditLogs';
import ScheduleSMS from './components/ScheduleSMS';
import ViewAllMessages from './components/ViewAllMessages';
import MessageArea from './components/MessageArea';

export default async () => {
  render(<Extension />, document.body);
};

const API_URL = 'https://dev-api.zuperapps.com/api/v1';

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

const formatTimestamp = (dateValue: any, timeValue?: any) => {
  return formatMessageTime(timeValue ?? dateValue);
};

function Extension() {
  const [activeTab, setActiveTab] = useState('sms');
  const [phone, setToPhone] = useState('');
  const [message, setMessage] = useState('');
  const [localMessages, setLocalMessages] = useState<any[]>([]);

  const { data, query } = shopify;
  const orderId = data.selected?.[0]?.id;

  // Fetch order details (customer phone)
  useEffect(() => {
    async function fetchOrder() {
      if (!orderId) return;

      const orderQuery = (await query(
        `query ($id: ID!) {
          order(id: $id) {
            id
            name
            customer {
              id
              firstName
              lastName
              email
              phone
            }
            shippingAddress {
              phone
            }
          }
        }`,
        { variables: { id: orderId } },
      )) as any;
      const order = orderQuery?.data?.order;

      if (order) {
        const fetchedPhone =
          order.customer?.phone || order.shippingAddress?.phone || '';
        setToPhone(String(fetchedPhone));
        if (order.customer?.email) {
          setContactEmail(order.customer.email);
        }
      }
    }

    fetchOrder();
  }, [orderId]);

  // const [fromNumbers, setFromNumbers] = useState<{ from_number: string }[]>([]);
  const [fromNumbers, setFromNumbers] = useState<
    { label: string; value: string }[]
  >([]);
  const [selectedFrom, setSelectedFrom] = useState('');
  const [shop, setShop] = useState('');
  const [shopEmail, setShopEmail] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [smsLogs, setSmsLogs] = useState<any[]>([]);
  const isFetchingRef = useRef(false);
  const isTypingRef = useRef(false);
  // Fetch shop domain
  useEffect(() => {
    async function fetchShop() {
      const result = (await query(`
            query {
              shop {
                id
                name
                myshopifyDomain
                email   
              }
            }
          `)) as any;
      const domain = result?.data?.shop?.myshopifyDomain;
      const email = result?.data?.shop?.email;

      if (domain) setShop(domain);
      if (email) setShopEmail(email);
    }

    fetchShop();
  }, []);

  // Fetch from-numbers from accounts integrations
  useEffect(() => {
    async function fetchFromNumbers() {
      if (!shop) return;

      try {
        const res = await fetch(
          `${API_URL}/shopify/from-numbers?portalId=${shop}`,
          // {
          //   headers: {
          //     'ngrok-skip-browser-warning': 'true',
          //   },
          // },
        );
        const numbers = await res.json();

        const rawData = numbers?.data?.data || numbers?.data;
        const rawItems = Array.isArray(rawData)
          ? rawData
          : rawData
            ? [rawData]
            : [];

        const normalizePhone = (value: string) => {
          if (!value) return '';

          // If it's NOT a phone number (contains letters), return as-is
          if (/[a-zA-Z]/.test(value)) {
            return value.trim();
          }

          // Normalize only real numbers
          let cleaned = value.replace(/[^\d+]/g, '');
          cleaned = cleaned.replace(/(?!^)\+/g, '');

          if (!cleaned.startsWith('+')) {
            cleaned = `+${cleaned}`;
          }

          return cleaned;
        };

        const normalizedNumbers = rawItems
          .map((item: any) => {
            if (!item) return null;

            let number = '';
            let name = '';

            if (typeof item === 'string') {
              number = item;
            } else if (item.data) {
              number = item.data;
            } else if (item.from_number) {
              number = item.from_number;
            } else if (item.digits) {
              number = item.digits;
            }

            if (item.name) {
              name = item.name;
            }

            // FIX HERE
            const isNameOnly = number && /[a-zA-Z]/.test(number);

            if (isNameOnly) {
              return {
                label: number,
                value: number,
              };
            }

            const normalized = normalizePhone(number);
            if (!normalized) return null;

            return {
              label: name ? `${name} (${normalized})` : normalized,
              value: normalized,
            };
          })
          .filter(
            (item): item is { label: string; value: string } => item !== null,
          );
        setFromNumbers(normalizedNumbers);

        // const defaultFrom = normalizedNumbers[0]?.from_number || '';
        const defaultFrom = normalizedNumbers[0]?.value || '';
        if (defaultFrom) setSelectedFrom(defaultFrom);
        // const defaultFrom = rawData;

        console.log('From Number(Raw Data): ', defaultFrom);
      } catch (err) {
        // console.error('Failed to fetch from-numbers:', err);
      }
    }

    fetchFromNumbers();
  }, [shop]);

  const tabs = [
    { key: 'sms', label: 'SMS', component: null },
    { key: 'schedule', label: 'Scheduled SMS', component: null },
    {
      key: 'audit',
      label: 'Audit Logs',
      component: <AuditLogs />,
    },
    {
      key: 'viewAll',
      label: 'History',
      component: <ViewAllMessages messages={[]} />,
    },
  ];

  function getLogTimestamp(log: any) {
    if (log.created_at) return new Date(log.created_at).getTime();
    if (log.timestamp) return new Date(log.timestamp).getTime();
    if (log.date) {
      const d = new Date(log.date);
      if (!isNaN(d.getTime())) return d.getTime();
    }

    return 0;
  }

  const fetchMessages = async (toNumber: string) => {
    if (!shop || !orderId || isFetchingRef.current || !toNumber) return;

    isFetchingRef.current = true;

    try {
      const params = new URLSearchParams({
        portalId: shop,
        objectId: orderId,
        toNumber: toNumber || '',
      });
      params.set('toNumber', toNumber);
      // console.log(params.toString());
      const res = await fetch(
        `${API_URL}/shopify/messages?${params.toString()}`,
        // {
        //   headers: {
        //     'ngrok-skip-browser-warning': 'true',
        //   },
        // },
      );

      if (!res.ok) throw new Error(`API failed: ${res.status}`);

      const payload = await res.json();

      const fetchedLogs: any[] = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload?.data?.data)
            ? payload.data.data
            : [];
      // setSmsLogs((prev) => {
      //   const map = new Map();

      //   [...prev, ...fetchedLogs].forEach((msg) => {
      //     map.set(msg.id, msg);
      //   });

      //   const newLogs = Array.from(map.values());

      //   if (JSON.stringify(prev) === JSON.stringify(newLogs)) {
      //     return prev;
      //   }

      //   return newLogs;
      // });
      setSmsLogs((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(fetchedLogs)) {
          return prev;
        }
        return fetchedLogs;
      });
    } catch (err) {
      console.error('Failed to fetch SMS logs:', err);
      setSmsLogs([]);
    } finally {
      isFetchingRef.current = false;
    }
  };

  useEffect(() => {
    if (!shop || !orderId || !phone) return;

    fetchMessages(phone);

    const interval = setInterval(() => {
      fetchMessages(phone);
    }, 10000);

    return () => clearInterval(interval);
  }, [shop, orderId, phone]);
  
  const mergedMessages = useMemo(() => {
    const apiMessages = (smsLogs || []).filter((msg) => {
      const isScheduled =
        msg.status === 'scheduled' ||
        msg.isScheduled ||
        (msg.sendAt && new Date(msg.sendAt) > new Date());

      return !isScheduled;
    });

    const tempMessages = localMessages || [];

    const filteredTemp = tempMessages.filter((temp) => {
      return !apiMessages.some(
        (api) =>
          api.message === temp.message &&
          Math.abs(
            new Date(api.created_at).getTime() -
              new Date(temp.created_at).getTime(),
          ) < 5000,
      );
    });

    return [...apiMessages, ...filteredTemp];
  }, [smsLogs, localMessages]);

  const last3DaysMessages = useMemo(() => {
    if (!mergedMessages.length) return [];

    const grouped: Record<string, any[]> = {};

    mergedMessages.forEach((msg) => {
      const date = new Date(
        msg.created_at || msg.timestamp || msg.createdAt,
      ).toLocaleDateString('en-CA');

      if (!grouped[date]) grouped[date] = [];
      grouped[date].push(msg);
    });

    const sortedDatesDesc = Object.keys(grouped).sort(
      (a, b) => new Date(b).getTime() - new Date(a).getTime(),
    );

    const latest3Dates = sortedDatesDesc.slice(0, 3);

    const finalDates = latest3Dates.sort(
      (a, b) => new Date(a).getTime() - new Date(b).getTime(),
    );

    const result: any[] = [];

    finalDates.forEach((date) => {
      const msgs = grouped[date].sort(
        (a, b) => getLogTimestamp(a) - getLogTimestamp(b),
      );
      result.push(...msgs);
    });

    return result;
  }, [mergedMessages]);

  const messagePayload = {
    origin: {
      portalId: shop,
      objectId: orderId,
      objectType: 'ORDER',
      email: contactEmail || shopEmail,
      isTimeLine: false,
      from: selectedFrom,
    },
    fields: {
      'Phone Number': phone,
      Message: message,
    },
  };

  console.log('Send Msg payload: ', messagePayload);
  const legacyFromNumbers = fromNumbers;

  const sendSms = async (msg: string) => {
    const tempId = `temp-${Date.now()}`;

    const optimisticMessage = {
      id: tempId,
      message: msg,
      direction: 'outbound',
      created_at: new Date().toISOString(),
      isTemp: true, // mark temporary
    };

    //  STEP 1: Show instantly
    setLocalMessages((prev) => [...prev, optimisticMessage]);

    try {
      const payload = {
        ...messagePayload,
        fields: {
          'Phone Number': phone,
          Message: msg,
        },
      };

      const response = await fetch(`${API_URL}/shopify/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) throw new Error();

      // STEP 2: Refresh from API
      fetchMessages(phone);
    } catch (err) {
      console.error(err);

      // STEP 3: Remove failed temp message silently
      setLocalMessages((prev) => prev.filter((m) => m.id !== tempId));
    }
  };

  const handleMessage = (e: any) => {
    const value = e?.target?.value || '';
    setMessage(value);
  };

  return (
    <s-admin-action heading="SMS">
      <s-box>
        <s-query-container>
          <s-stack
            direction="inline"
            justifyContent="space-between"
            paddingBlockEnd="small"
            paddingInlineStart="small"
            paddingInlineEnd="small"
          >
            <s-stack direction="inline">
              {tabs.map((tab) => (
                <s-button
                  key={tab.key}
                  variant={activeTab === tab.key ? 'secondary' : 'tertiary'}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                </s-button>
              ))}
            </s-stack>
          </s-stack>
        </s-query-container>

        {/* {tabs.find(tab => tab.key === activeTab ).component} */}

        {/* Make this as Component and call through all the before called array */}
        {activeTab === 'sms' && (
          <s-section>
            <s-stack
              paddingBlockEnd="small"
              paddingInlineStart="small"
              paddingInlineEnd="small"
            >
              <s-grid gridTemplateColumns="5fr 5fr" columnGap="small">
                <s-grid-item>
                  <s-select
                    label="From Number"
                    required
                    value={selectedFrom}
                    placeholder="Select a phone number"
                    onChange={(e: any) => {
                      setSelectedFrom(String(e.target.value));
                    }}
                  >
                    {fromNumbers.length > 0 ? (
                      fromNumbers.map((num) => (
                        <s-option key={num.value} value={num.value}>
                          {num.label}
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
                    label="Contact"
                    value={phone}
                    required
                    placeholder="Select a contact"
                    onChange={(e: any) => setToPhone(String(e.target.value))}
                  >
                    {phone ? <s-option value={phone}>{phone}</s-option> : null}
                  </s-select>
                </s-grid-item>
              </s-grid>

              <s-box paddingBlockStart="large">
                <s-stack direction="block" gap="small">
                  {[...last3DaysMessages]
                    .sort((a, b) => getLogTimestamp(a) - getLogTimestamp(b))
                    .map((msg, index) => {
                      const currentDate = formatDateOnly(
                        msg.date || msg.createdAt || msg.created_at || '',
                      );
                      const previousDate =
                        index > 0
                          ? formatDateOnly(
                              last3DaysMessages[index - 1].date ||
                                last3DaysMessages[index - 1].createdAt ||
                                last3DaysMessages[index - 1].created_at ||
                                null,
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
                                  <s-text>
                                    {msg.message || msg.text || ''}
                                  </s-text>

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

              <s-stack paddingBlockStart="base">
                {/* <MessageArea
                  onSend={(msg) => {
                    sendSms(msg);
                  }}
                /> */}
                <MessageArea
                  value={message}
                  onChange={(val) => setMessage(val)}
                  onSend={(msg) => {
                    sendSms(msg);
                    setMessage(''); // clear input
                  }}
                />
                <s-stack alignItems="end"></s-stack>
              </s-stack>
            </s-stack>
          </s-section>
        )}
        {activeTab === 'schedule' && (
          <s-stack>
            <ScheduleSMS
              defaultToContact={phone}
              fromNumbers={legacyFromNumbers}
              defaultFromNumber={selectedFrom || undefined}
              orderId={orderId}
              contactEmail={contactEmail || shopEmail}
              portalId={shop}
              messages={smsLogs}
              onAddMessage={() => fetchMessages(phone)}
              onRefresh={() => fetchMessages(phone)}
            />
          </s-stack>
        )}

        {activeTab === 'audit' && (
          <AuditLogs portalId={shop} orderId={orderId} toNumber={phone} />
        )}
        {activeTab === 'viewAll' && (
          <ViewAllMessages
            portalId={shop}
            orderId={orderId}
            toNumber={phone}
            messages={smsLogs}
          />
        )}
      </s-box>
    </s-admin-action>
  );
}
