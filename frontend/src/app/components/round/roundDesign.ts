import RoundTable from "./RoundTable";
import RoundResults from "./RoundResults";
import RoundLog from "./RoundLog";

export type RoundModule = { RoundTable: typeof RoundTable; RoundResults: typeof RoundResults; RoundLog: typeof RoundLog };
export { RoundTable, RoundResults, RoundLog };
