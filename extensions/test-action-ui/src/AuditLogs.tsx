import { useState, useMemo, useEffect } from 'preact/hooks';

interface AuditLogsProps {
  portalId?: string;
  orderId?: string;
  toNumber?: string;
}

// const API_URL = 'https://uncurable-hysteretic-cohen.ngrok-free.dev/api/v1';
const API_URL = 'https://dev-api.zuperapps.com/api/v1';

const normalizePhone = (value: string) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits ? `+${digits}` : '';
};

const statusTone = (status: string) => {
  switch ((status || '').toLowerCase()) {
    case 'success':
      return 'success';
    case 'cancelled':
      return 'critical';
    case 'scheduled':
      return 'caution';
    case 'failed':
      return 'caution';
    default:
      return 'neutral';
  }
};

const truncateMessage = (message: string, wordLimit = 4) => {
  const words = String(message || '').split(' ');
  if (words.length > wordLimit) {
    return words.slice(0, wordLimit).join(' ') + '...';
  }
  return String(message || '');
};


export default function AuditLogs({
  portalId,
  orderId,
  toNumber,
}: AuditLogsProps) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  const [page, setPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  useEffect(() => {
    const fetchLogs = async () => {
      if (!portalId || !orderId) return;

      setLoading(true);

      try {
        const params = new URLSearchParams({
          portalId,
          objectId: orderId,
          page: String(page),
          perPage: String(itemsPerPage),
        });

        // if (toNumber) {
        //   params.append('toNumber',   normalizePhone(toNumber));
        // }

        const res = await fetch(
          `${API_URL}/shopify/message-logs?${params.toString()}`,
          // {
          //   headers: {
          //     'ngrok-skip-browser-warning': 'true',
          //   },
          // },
        );

        const response = await res.json();
        const logsData = response?.data || response;
        const newTotalPages = logsData?.metaData?.totalPages || 1;

        setLogs(logsData?.logs || []);
        setTotalPages(newTotalPages);
        setTotal(logsData?.metaData?.total || 0);
        if (page > newTotalPages) {
          setPage(newTotalPages);
        }

      } catch (err) {
        console.error('Failed to fetch logs:', err);
        setLogs([]);
      } finally {
        setLoading(false);
      }
    };

    fetchLogs();
  }, [portalId, orderId, page, itemsPerPage, toNumber, refreshKey]);

  return (
    <s-query-container>
      <s-stack alignItems="end">
        <s-stack>
          <s-button
            variant="primary"
            onClick={() => setRefreshKey((prev) => prev + 1)}
          >
            Refresh
          </s-button>
        </s-stack>
      </s-stack>
      <s-stack direction="block" gap="small">
        {logs?.length > 0 && (
          <s-box paddingBlockStart="small">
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
                  <s-paragraph tone="info">Status</s-paragraph>
                </s-table-header>
                <s-table-header>
                  <s-paragraph tone="info">Failed reason</s-paragraph>
                </s-table-header>
                <s-table-header>
                  <s-paragraph tone="info">Created Date</s-paragraph>
                </s-table-header>
              </s-table-header-row>
              <s-table-body>
                {logs.map((log, index) => (
                  <s-table-row key={log.id || index}>
                    <s-table-cell>{log.rowNo || index + 1}</s-table-cell>
                    <s-table-cell>
                      {log.from_phone_number || log.from}
                    </s-table-cell>
                    <s-table-cell>
                      {log.to_phone_number || log.sent}
                    </s-table-cell>
                    <s-table-cell>
                      {truncateMessage(log.message || log.Message)}
                      {/* {log.message || ''} */}
                    </s-table-cell>
                    <s-table-cell>
                      <s-badge tone={statusTone(log.status)}>
                        {log.status || '-'}
                      </s-badge>
                    </s-table-cell>
                    <s-table-cell>
                      {log.failed_reason || log.failedReason || '-'}
                    </s-table-cell>
                    <s-table-cell>
                      {(() => {
                        const raw = log.created_at || log.createdAt;
                        if (!raw) return '-';

                        const dateObj = new Date(raw);
                        //DD / MM / YYYY;
                        const date = dateObj.toLocaleDateString('en-GB');
                        const time = dateObj.toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        });

                        return `${date}, ${time.toLowerCase()}`;
                      })()}
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          </s-box>
        )}

        {!loading && logs?.length === 0 && (
          <s-stack paddingBlock="base" alignItems="center">
            <s-stack>
              <s-text tone="info">Nothing here yet</s-text>
            </s-stack>
            <s-stack>
              <s-text>No logs found.</s-text>
            </s-stack>
          </s-stack>
        )}

        {logs?.length > 0 && (
          <s-stack
            direction="inline"
            justifyContent="space-between"
            alignItems="center"
            padding="small"
          >
            <s-stack direction="inline" alignItems="center" gap="small">
              <s-select
                value={String(itemsPerPage)}
                onChange={(e: any) => {
                  setItemsPerPage(Number(e.target.value));
                  setPage(1);
                }}
              >
                <s-option value="10">10</s-option>
                <s-option value="25">25</s-option>
                <s-option value="30">30</s-option>
              </s-select>
            </s-stack>

            <s-stack direction="inline" alignItems="center" gap="small">
              <s-button disabled={page === 1} onClick={() => setPage(1)}>
                First
              </s-button>
              <s-button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Prev
              </s-button>
              <s-text>
                {page}/{totalPages}
              </s-text>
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
    </s-query-container>
  );
}
