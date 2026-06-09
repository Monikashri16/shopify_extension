import "@shopify/ui-extensions/preact";
import { render } from "preact";

export default async () => {
  render(<Extension />, document.body);
};

function Extension() {

  const { navigation } = shopify;
  const handleOpenCreateAction = () => {
    // the `handle` in your admin action's shopify.extension.toml
    navigation.navigate("extension://test-action-ui");
  };

  const handleContact = () => {
    return navigation.navigate("https://zuperapps.com/");
  };

  const handleFAQ = () => {
    return navigation.navigate("https://zuperapps.com/pages/contact");
  };

  return (
    <s-admin-block heading="Zuperapps-SMS">
      <s-stack
        padding="small"
        direction="inline"
        justifyContent="space-between"
      >
        {/* Left side button */}
        <s-button onClick={handleOpenCreateAction} variant="primary">
          To Send SMS
        </s-button>

        {/* Right side buttons grouped together with gap */}
      </s-stack>
      {/* <s-stack direction="inline" justifyContent="space-between"> */}
      {/* <s-stack alignItems="end"> */}
      {/* <s-text tone="success">© 2026, ZuperApps Powered By AmWhiz. </s-text>
        </s-stack> */}
      <s-stack direction="inline" justifyContent="end" gap="small">
        <s-link href="https://zuperapps.com/">Visit Us</s-link>
        <s-link href="https://zuperapps.com/pages/contact">Contact Us</s-link>
        <s-text tone="success">© 2026, ZuperApps.</s-text>
      </s-stack>

      {/* <s-button onClick={handleContact} variant="tertiary">
            Visit Us
          </s-button> */}
      {/* <s-button onClick={handleFAQ} variant="tertiary">
            Contact Us
          </s-button> */}
      {/* </s-stack> */}
    </s-admin-block>
  );
}
