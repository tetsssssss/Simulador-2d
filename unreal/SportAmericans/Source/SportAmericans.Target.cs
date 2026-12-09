using UnrealBuildTool;
public class SportAmericansTarget : TargetRules {
  public SportAmericansTarget(TargetInfo Target) : base(Target) { Type = TargetType.Game; DefaultBuildSettings = BuildSettingsVersion.Latest; IncludeOrderVersion = EngineIncludeOrderVersion.Latest; ExtraModuleNames.Add("SportAmericans"); }
}
