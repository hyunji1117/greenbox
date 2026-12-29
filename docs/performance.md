### 3-1. (2026.06) 첫 로드에서 차트 라이브러리 분리

마트에서 장을 보며 쓰는 앱이라 약한 네트워크를 기본으로 봤습니다. Lighthouse(모바일 / Slow 4G) 베이스라인에서 병목은 첫 화면이 뜨는 속도(LCP 6.2s)였고, 번들을 분석하니 분석 탭 한 곳에서만 쓰는 recharts(약 343KB)가 모든 사용자의 첫 로드에 들어 있었습니다. `next/dynamic`으로 그 탭을 열 때만 불러오도록 나눴습니다.

| 지표                     | Before | After      | 변화     |
| ------------------------ | ------ | ---------- | -------- |
| `/` First Load JS        | 240 kB | **117 kB** | **−51%** |
| Performance              | 62     | **72**     | +10      |
| Largest Contentful Paint | 6.2s   | **4.7s**   | −24%     |
| Speed Index              | 7.2s   | **4.9s**   | −32%     |
| Total Blocking Time      | 50ms   | **10ms**   | −80%     |

<div align="center">
<table>
<tr>
<td align="center"><b>Before</b><br/>Performance 62</td>
<td align="center"><b>After</b><br/>Performance 72</td>
</tr>
<tr>
<td><img width="380" alt="Lighthouse before (mobile, Slow 4G)" src="images/lh-before-mobile-score.png" /></td>
<td><img width="380" alt="Lighthouse after (mobile, Slow 4G)" src="images/lh-after-mobile-score.png" /></td>
</tr>
</table>
</div>

이후 2026.11.05 탭 개편으로 분석 탭을 통계 탭으로 바꾸면서 recharts는 걷어냈습니다([#53](https://github.com/hyunji1117/greenbox/pull/53)).
