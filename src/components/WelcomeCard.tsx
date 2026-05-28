import { TextAttributes } from '@opentui/core'

export function WelcomeCard({ cwd }: { cwd: string }) {
  return (
    <box
      alignItems="center"
      justifyContent="center"
      padding={2}
      border={true}
      borderStyle="rounded"
      borderColor="#565f89"
      backgroundColor="#1a1b26"
    >
      <ascii-font font="tiny" text="TuDi" />
      <text attributes={TextAttributes.DIM} content={`  ${cwd}  `} />
      <text>大圣安好，小神乃是卦山土地，不知有何差遣？</text>
    </box>
  )
}
