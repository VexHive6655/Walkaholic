param([Parameter(Mandatory)][string]$Kind,[string]$Available='', [string]$Author='')
$ErrorActionPreference='Stop'
$config=Get-Content -LiteralPath "$PSScriptRoot/routes.json" -Raw | ConvertFrom-Json -AsHashtable
if (!$config.routes.Contains($Kind)) { throw "未知任务类型：$Kind" }
$allowed=($Available -split ',').Trim()
$authors=($Author -split ',').Trim()
if ($Kind -eq 'review' -and !$Author.Trim()) {throw '审核必须指定 -Author，多个作者用逗号分隔'}
foreach($key in $config.routes[$Kind]) {
  $id=$config.models[$key]
  if ($id -and $id -in $allowed -and $id -notin $authors) {
    return ([ordered]@{kind=$Kind;action='suggest';route=$id} | ConvertTo-Json -Compress)
  }
}
$action=if($Kind -eq 'review'){'human_review'}else{'main_session'}
[ordered]@{kind=$Kind;action=$action;route=$null} | ConvertTo-Json -Compress
