import PropTypes from "prop-types";
import Input from "@/shared/components/Input";
import Select from "@/shared/components/Select";

/** How an Azure connection picks a deployment: always the same one, or by the requested model. */
export default function AzureDeploymentPoolFields({ data, onChange }) {
  const isPool = data.deploymentMode === "pool";
  return (
    <>
      <Select
        label="Deployments"
        value={data.deploymentMode}
        onChange={(event) => onChange({ ...data, deploymentMode: event.target.value })}
        options={[
          { value: "fixed", label: "Always use the deployment above" },
          { value: "pool", label: "Choose from a list of deployments" },
        ]}
      />
      {isPool ? (
        <Input
          label="Deployment names"
          value={data.deploymentNames}
          onChange={(event) => onChange({ ...data, deploymentNames: event.target.value })}
          placeholder="gpt-4o, gpt-4o-mini"
          hint="Separate the Azure deployment names with commas."
        />
      ) : null}
    </>
  );
}

AzureDeploymentPoolFields.propTypes = {
  data: PropTypes.shape({
    deploymentMode: PropTypes.string,
    deploymentNames: PropTypes.string,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
};
