using UnrealBuildTool;
public class SportAmericans : ModuleRules {
  public SportAmericans(ReadOnlyTargetRules Target) : base(Target) {
    PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
    PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine", "Json", "JsonUtilities", "WebSockets" });
  }
}
