# Preview Harness Sample

This fixture is intentionally closer to a real solution note so the preview
pipeline exercises inline math, display math, headings, lists, and paragraphs
in one pass.

## 1. Limit

We start from the display formula:
\[
\lim_{x \to 0}
\frac{\ln\!\left(e^{\sin x} + \sqrt[3]{1-\cos x}\right) - \sin x}
{\arctan\!\left(4\sqrt[3]{1-\cos x}\right)}.
\]

Set \(t = \sqrt[3]{1-\cos x}\). Then \(t \to 0\), and
\[
\ln\!\left(e^{\sin x}+t\right)-\sin x
=\ln\!\left(e^{\sin x}(1+te^{-\sin x})\right)-\sin x
=\ln(1+te^{-\sin x}).
\]

Because \(e^{-\sin x}\to1\), the numerator is \(\sim t\), while
\[
\arctan(4t)\sim 4t.
\]

So the limit is
\[
\boxed{\frac14 }.
\]

## 2. Integral

For the integral \(I = \int_0^{\pi/2}\frac{e^x(1+\sin x)}{1+\cos x}\,dx\),
notice that
\[
\tan\frac x2=\frac{\sin x}{1+\cos x},\qquad
\left(\tan\frac x2\right)'=\frac1{1+\cos x}.
\]

Therefore,
\[
\left(e^x\tan\frac x2\right)'
=e^x\tan\frac x2+e^x\frac1{1+\cos x}
=e^x\frac{\sin x+1}{1+\cos x}.
\]

This means the integral is simply
\[
I=\int_0^{\pi/2}\left(e^x\tan\frac x2\right)'dx
=e^{\pi/2}\tan\frac{\pi}{4}-e^0\tan0
=e^{\pi/2}.
\]

## 3. Mixed Delimiters

The harness should also accept inline dollar math like $a^2+b^2=c^2$ and
display dollar math:

$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}.
$$

The bundled offline renderer should also handle note formulas copied with
unsupported extension commands:
$ f=x^{T}Cx\xlongequal{x=Qy}6y_{3}^{2} $,
where
$ Q=\left(\begin{array}{ccc}\frac{1}{\sqrt{2}}&\frac{1}{\sqrt{3}}&\frac{1}{\sqrt{6}}\\-\frac{1}{\sqrt{2}}&\frac{1}{\sqrt{3}}&\frac{1}{\sqrt{6}}\\0&-\frac{1}{\sqrt{3}}&\frac{2}{\sqrt{6}}\end{array}\right) $.

## 4. Standard Inline Parentheses Regression

标准行内公式内部的普通括号不能被宽松括号规则二次转换。

例如这段应该整体正常渲染，不应该出现局部红色错误：
\( I = \int_0^{\pi/2}\frac{e^x(1+\sin x)}{1+\cos x}\,dx \).

OCR dangling inline formula should be repaired instead of leaking raw TeX:
\(\int_{-2}^{-1} e^{-x^{3}} dx \underline{\qquad \qquad \qquad \qquad

## 5. Loose Delimiters From Notes

这一节用于测试从笔记里直接复制过来的宽松公式写法。

普通中文括号（这里不是公式）应该保持原样。

一阶线性方程：
[
y'+P(x)y=Q(x)
]

它的左边：
[
y'+P(x)y
]
差一点就是乘积导数。

如果取 (\mu(x))，并满足：
[
\mu'=P(x)\mu,
]
那么：
[
\mu y'+\mu P(x)y=(\mu y)'.
]

常系数试探 (y=e^{rx}) 时，(e^{rx}) 会保持形状稳定。

方向导数的速算公式也允许这种写法：
[
D_{\mathbf v方向}f(P)
===================

\frac{\nabla f(P)\cdot \mathbf v}{|\mathbf v|}
]

其中 (\mathbf v\neq \mathbf 0)。

## 6. Non-Math Safety Cases

这一节用于防止渲染规则误伤代码和普通文本。

行内代码里的 `(x^2+1)` 和 `$x$` 应该保持代码样式，不应该被 MathJax 接管。

价格文本也不是公式：The price is $5 and the fee is $6 today.

波浪线代码块中的公式源码也应该保持代码，不参与公式渲染：

~~~
\frac{a}{b}
(x^2+1)
$x$
~~~

代码块外面的 (z^2+1) 仍然应该按宽松行内公式渲染。

## 7. Blockquote Loose Math

这一节用于测试从回答或笔记里复制出来的引用块公式。

> 若方向与 (x) 轴正方向夹角为 (\theta)，则该方向的单位向量为
> [
> \mathbf u=(\cos\theta,\sin\theta)
> ]
> 方向导数定义为
> [
> D_{\mathbf u}f(x_0,y_0)
> ===================
>
> \lim_{t\to 0}
> \frac{
> f(x_0+t\cos\theta,\ y_0+t\sin\theta)-f(x_0,y_0)
> }{t}
> ]

> ((\cos\alpha,\cos\beta)) 不是不能用，但 ((\cos\theta,\sin\theta)) 更适合二元函数。
