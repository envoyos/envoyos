/**
 * Filters example: a menu that searches and picks any number of teams.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { FilterMenu, plainOptions } from "@envoyos/ui/filter-menu"

const TEAMS = plainOptions(["Design", "Engineering", "Support"])

/**
 * A menu that searches and picks any number of teams.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function MultiSelect() {
  const [selectedTeams, setSelectedTeams] = useState<ReadonlyArray<string>>([])

  return (
    <FilterMenu label="Team" all="All teams" options={TEAMS} value={selectedTeams} onValueChange={setSelectedTeams} />
  )
}
