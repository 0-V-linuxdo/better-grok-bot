import { definePlugin } from "@better-grok-bot/sdk";

const APP_CHUNK = /^assets\/index\.eager-app-[\w-]+\.js$/;
const PROMPT_EDITOR = /^assets\/chunk-prompt-editor-[\w-]+\.js$/;

/**
 * Grok Bot's composer still has the / skill list (sand-skill-listbox), but the
 * `sand_hide_slash_commands` feature gate turns the trigger off and skips loading
 * skills for it. Restore the original shortcut while this plugin is enabled.
 */
export default definePlugin({
	id: "slash-commands",
	name: "Slash Commands",
	description: "Bring back the / skill list in the composer when Grok Bot hides slash commands.",
	version: "0.1.0",
	apiVersion: 1,
	runtime: "runtime.ts",
	patches: [
		{
			id: "slash-commands-trigger",
			file: PROMPT_EDITOR,
			find: /(\i)=\[`\/`\],(\i)\[(\i)\]=\1\):\1=\2\[\3\];let (\i);(\i)\[(\i)\]===(\i)\?\4=\5\[(\i)\]:\(\4=\(\)=>!\7\.isOn\(\),\5\[\6\]=\7,\5\[\8\]=\4\)/,
			replace:
				'$1=[`/`],$2[$3]=$1):$1=$2[$3];let $4;$5[$6]===$7?$4=$5[$8]:($4=()=>globalThis.BetterGrokBot?.call("slash-commands","slashEnabled")??!$7.isOn(),$5[$6]=$7,$5[$8]=$4)',
			expect: 1,
		},
		{
			id: "slash-commands-load-skills",
			file: APP_CHUNK,
			find: /(\i)=(\i)\(`sand_hide_slash_commands`\)===`off`/,
			replace:
				'$1=globalThis.BetterGrokBot?.call("slash-commands","loadSkills")??($2(`sand_hide_slash_commands`)===`off`)',
			expect: 1,
		},
	],
});
