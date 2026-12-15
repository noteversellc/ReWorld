import {renderToStaticMarkup} from 'react-dom/server'
import {writeFileSync,mkdirSync} from 'node:fs'
import css from './site.css?inline'

const contact=<a href="mailto:noteversellc@gmail.com">noteversellc@gmail.com</a>
const revoke=<a href="https://myaccount.google.com/connections">Google 账号的第三方连接</a>
const pages=[
 {path:'',title:'ReWorld',body:<>
  <h1>为三维沙盘<br/>保留每一次修订</h1>
  <p>ReWorld 是一套三维场景共建工具。参与者可以在沙盘上标出与现场不同的地方，提交照片或文字。维护者对照证据检查修改建议，决定是否更新模型。</p>
  <h2>Google Drive 如何参与</h2>
  <p>ReWorld Drive Desktop 是维护者使用的归档工具。它通过 Google 授权在维护者自己的云端硬盘中创建 ReWorld 文件夹，用小文件检验写入与恢复能力。当前仅供项目维护者使用，未开启自动归档。</p>
  <p>浏览本说明站无需授权。授权文件的访问范围、保存期限和撤销方法见<a href="/privacy/">隐私政策</a>。</p>
 </>},
 {path:'privacy',title:'隐私政策',body:<>
  <h1>隐私政策</h1>
  <p>本政策适用于 ReWorld 的 Google Drive 连接工具和本说明站。浏览说明站不会发起 Google 授权。</p>
  <h2>访问哪些数据</h2>
  <p>连接工具申请 Google Drive 的 drive.file 权限，可管理由本应用创建或由你明确选择并允许本应用访问的文件。此权限包括创建、读取、修改和删除这些文件。应用不请求整个网盘的访问权限。</p>
  <p>工具读取账号邮箱以确认目标账号，读取容量和已用空间以检查归档条件。它读取文件名、文件标识、所属目录、所有权及共享状态，检查归档目录是否私有，并读回测试文件校验内容。</p>
  <h2>保存与共享</h2>
  <p>文件保存在授权账号的 Google Drive。授权凭据保存在维护者电脑和受限服务器上，用于离线访问。连接时通过 HTTPS 与 Google 通信。管理设备和服务器的人员可以接触相应设备上的数据。</p>
  <p>目前仅用无个人信息的测试文件验证连接。此连接不会自动上传参与者的照片或模型，不会把 Drive 内容送给 AI 服务，也不将 Google 用户数据出售或用于广告。本站由 Cloudflare Pages 托管，提供页面和保障安全时可能处理 IP 地址和请求信息。</p>
  <h2>撤销和删除</h2>
  <p>你可随时在{revoke}中移除 ReWorld 的访问权限。撤销授权不会删除已有文件。文件由你保留至自行删除，删除时可在 Google Drive 中按需清空回收站。授权配置保留到维护者移除连接或处理删除请求。需要清除本机和服务器的授权副本，请联系 {contact}，请勿发送密码或令牌。</p>
  <p>ReWorld 对 Google API 数据的使用与传输遵守 <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API 服务用户数据政策</a>，包括其中的有限使用要求。</p>
 </>},
 {path:'terms',title:'使用条款',body:<>
  <h1>使用条款</h1>
  <h2>适用范围</h2><p>ReWorld Drive Desktop 当前供项目维护者验证三维沙盘资料的存储和恢复。仅连接你有权使用的账号。未经许可，请勿上传他人照片、个人信息或受限制的模型。</p>
  <h2>资料与版本</h2><p>你保留对所提供资料的权利。连接网盘不会自动授予他人公开浏览或下载资料的权限。沙盘可能包含尚未核实的细节，不适合导航、测量或工程决策。</p>
  <h2>连接与停止使用</h2><p>授权可能过期，上传和恢复也可能因网络或存储空间不足而中断。请保留独立备份并核对恢复结果。你可随时在{revoke}中关闭访问。有关数据的处理方式，参见<a href="/privacy/">隐私政策</a>。</p>
 </>}
]
function Page({page}:{page:typeof pages[number]}){
 return <html lang="zh-CN"><head><meta charSet="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>{page.title==='ReWorld'?'ReWorld · 三维沙盘共建':page.title+' · ReWorld'}</title><style>{css}</style></head>
 <body><header><a href="/" className="logo">Re<span>World</span></a><nav>{pages.slice(1).map(p=><a key={p.path} aria-current={p===page?'page':undefined} href={'/'+p.path+'/'}>{p.title}</a>)}</nav></header>
 <main><small>REWORLD　/　{page.path?'2026.12.14':'三维沙盘共建'}</small>{page.body}</main>
 <footer>联系 ReWorld　{contact}</footer></body></html>
}
for(const page of pages){
 const dest='output/brand/'+page.path
 mkdirSync(dest,{recursive:true})
 writeFileSync(dest+'/index.html','<!doctype html>'+renderToStaticMarkup(<Page page={page}/>))
}
